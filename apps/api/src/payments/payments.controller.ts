import {
  Controller,
  Post,
  Body,
  HttpCode,
  Inject,
  Headers,
  UnauthorizedException,
  ForbiddenException,
  Logger,
  Optional,
  Request,
  UseGuards,
} from '@nestjs/common';
import { Objective, TracerService } from '@nestjs/observe';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { Role } from '../decorators/role.enum';
import { createHmac, timingSafeEqual } from 'crypto';
import { PaymentsService } from './payments.service';
import { PrismaService } from '../infra/prisma/prisma.service';
import { ClientProxy } from '@nestjs/microservices';
import { ConfirmPaymentDto } from './dto/confirm-payment.dto';

interface PaymentActor {
  role: string;
  profileId?: string;
}

@Controller('payments')
export class PaymentsController {
  private readonly logger = new Logger(PaymentsController.name);

  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly prisma: PrismaService,
    @Inject('RMQ_CLIENT') private readonly client: ClientProxy,
    @Optional() private readonly tracer?: TracerService,
  ) {}

  private verifyWebhookSignature(
    dataId: string,
    xSignature?: string,
    xRequestId?: string,
  ): boolean {
    const secret = process.env.MP_WEBHOOK_SECRET;
    if (!secret) {
      return process.env.NODE_ENV !== 'production';
    }
    if (!xSignature || !xRequestId) {
      return false;
    }

    const parts = Object.fromEntries(
      xSignature.split(',').map((entry) => {
        const [k, v] = entry.split('=');
        return [k?.trim(), v?.trim()];
      }),
    );

    if (!parts.ts || !parts.v1) {
      return false;
    }

    const rawTs = Number(parts.ts);
    const tsSeconds = rawTs > 1e12 ? rawTs / 1000 : rawTs;
    if (
      !Number.isFinite(tsSeconds) ||
      Math.abs(Date.now() / 1000 - tsSeconds) > 300
    ) {
      return false;
    }

    const manifest = `id:${dataId};request-id:${xRequestId};ts:${parts.ts};`;
    const expected = createHmac('sha256', secret)
      .update(manifest)
      .digest('hex');

    try {
      return timingSafeEqual(
        Buffer.from(expected, 'hex'),
        Buffer.from(parts.v1, 'hex'),
      );
    } catch {
      return false;
    }
  }

  @Post('confirm')
  @Roles(Role.Company, Role.Admin)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @HttpCode(200)
  async confirmPayment(@Body() body: ConfirmPaymentDto, @Request() req: any) {
    return this.processPayment(body.paymentId, {
      role: req.user.role,
      profileId: req.user.profileId,
    });
  }

  @Post('/webhooks/mercadopago')
  @Objective({ availability: 99.9, latency: { underMs: 1500, target: 99 } })
  @HttpCode(200)
  async handleWebhook(
    @Body() body: any,
    @Headers('x-signature') xSignature?: string,
    @Headers('x-request-id') xRequestId?: string,
  ) {
    if (body?.type === 'payment' && body?.data?.id) {
      const paymentId = body.data.id.toString();

      if (!this.verifyWebhookSignature(paymentId, xSignature, xRequestId)) {
        throw new UnauthorizedException('Assinatura do webhook inválida.');
      }

      return this.processPayment(paymentId);
    }
    return { received: true };
  }

  private async processPayment(paymentId: string, actor?: PaymentActor) {
    const runWebhook = async (span?: {
      addTags: (tags: Record<string, string | number | boolean>) => unknown;
    }) => {
      span?.addTags({ paymentId });

      if (typeof this.prisma.transaction.findUnique === 'function') {
        const existingTx = await this.prisma.transaction.findUnique({
          where: { paymentId },
        });
        if (existingTx && existingTx.status === 'APPROVED') {
          if (actor && actor.role !== Role.Admin) {
            const job = await this.prisma.job.findUnique({
              where: { id: existingTx.jobId },
            });
            if (job && job.companyId !== actor.profileId) {
              throw new ForbiddenException(
                'Você não tem permissão para confirmar este pagamento.',
              );
            }
          }
          this.tracer
            ?.counter('hubb.payments.webhook_duplicate', {
              description: 'Duplicate approved Mercado Pago webhooks skipped',
            })
            .increment();
          this.logger.log(
            `[PaymentsWebhook] Duplicate approved webhook for payment ${paymentId}. Skipping.`,
          );
          return { received: true, duplicate: true };
        }
      }

      const paymentInfo = await this.paymentsService.verifyPayment(paymentId);
      if (!paymentInfo) {
        return { received: true };
      }

      const { jobId, appId, status } = paymentInfo;
      span?.addTags({ jobId, appId, status });

      if (status === 'refunded' || status === 'charged_back') {
        if (typeof this.prisma.transaction.updateMany === 'function') {
          await this.prisma.transaction.updateMany({
            where: { paymentId },
            data: { status: 'REFUNDED' },
          });
        }
        this.tracer
          ?.counter('hubb.payments.webhook_refunded', {
            description: 'Refunded/charged back Mercado Pago webhooks',
          })
          .increment();
        this.logger.log(
          `[PaymentsWebhook] Payment ${paymentId} marked as REFUNDED (${status}).`,
        );
        return { received: true, status: 'REFUNDED' };
      }

      if (status === 'rejected' || status === 'cancelled') {
        this.tracer
          ?.counter('hubb.payments.webhook_rejected', {
            description: 'Rejected/cancelled Mercado Pago webhooks',
          })
          .increment();
        this.logger.log(
          `[PaymentsWebhook] Payment ${paymentId} was ${status}. Not approving.`,
        );
        return { received: true, status };
      }

      const job = await this.prisma.job.findUnique({
        where: { id: jobId },
      });

      if (!job) {
        return { received: true };
      }

      if (actor && actor.role !== Role.Admin && job.companyId !== actor.profileId) {
        throw new ForbiddenException(
          'Você não tem permissão para confirmar este pagamento.',
        );
      }

      if (typeof this.prisma.application?.findFirst === 'function') {
        const application = await this.prisma.application.findFirst({
          where: { id: appId, jobId },
        });
        if (!application) {
          this.logger.warn(
            `[PaymentsWebhook] Application ${appId} does not belong to Job ${jobId}. Ignoring payment ${paymentId}.`,
          );
          return { received: true };
        }
      }

      if (
        paymentInfo.amountCents > 0 &&
        job.paymentAmountCents > 0 &&
        paymentInfo.amountCents < job.paymentAmountCents
      ) {
        this.logger.warn(
          `[PaymentsWebhook] Amount mismatch for payment ${paymentId}: received ${paymentInfo.amountCents}, expected ${job.paymentAmountCents}.`,
        );
        return { received: true, status: 'AMOUNT_MISMATCH' };
      }

      const config = await this.prisma.globalConfig.findFirst();
      const feePct = config ? config.platformFeePercentage : 10.0;
      const totalAmountCents =
        paymentInfo.amountCents > 0
          ? paymentInfo.amountCents
          : job.paymentAmountCents;
      const feeCents = Math.round((totalAmountCents * feePct) / 100);

      if (status === 'pending' || status === 'in_process') {
        const pendingTx =
          typeof this.prisma.transaction.findFirst === 'function'
            ? await this.prisma.transaction.findFirst({
                where: {
                  jobId,
                  applicationId: appId,
                  status: 'PENDING',
                },
              })
            : null;

        if (pendingTx && typeof this.prisma.transaction.update === 'function') {
          await this.prisma.transaction.update({
            where: { id: pendingTx.id },
            data: { paymentId, amountCents: totalAmountCents, feeCents },
          });
        } else {
          await this.prisma.transaction.upsert({
            where: { paymentId },
            update: {
              status: 'PENDING',
              amountCents: totalAmountCents,
              feeCents,
            },
            create: {
              jobId,
              applicationId: appId,
              amountCents: totalAmountCents,
              feeCents,
              status: 'PENDING',
              paymentId,
            },
          });
        }

        this.tracer
          ?.counter('hubb.payments.webhook_pending', {
            description: 'Pending/in_process Mercado Pago webhooks',
          })
          .increment();
        this.logger.log(
          `[PaymentsWebhook] Payment ${paymentId} is ${status} for Job ${jobId}, App ${appId}.`,
        );
        return { received: true, status: 'PENDING' };
      }

      if (paymentInfo.approved) {
        const transitionApproval = async (tx: any): Promise<boolean> => {
          if (typeof tx.transaction.updateMany === 'function') {
            const updatedByPaymentId = await tx.transaction.updateMany({
              where: { paymentId, status: { not: 'APPROVED' } },
              data: {
                status: 'APPROVED',
                amountCents: totalAmountCents,
                feeCents,
              },
            });
            if (updatedByPaymentId && updatedByPaymentId.count > 0) {
              return true;
            }
          }

          const pendingTx =
            typeof tx.transaction.findFirst === 'function'
              ? await tx.transaction.findFirst({
                  where: {
                    jobId,
                    applicationId: appId,
                    status: 'PENDING',
                    paymentId: null,
                  },
                })
              : null;

          if (pendingTx && typeof tx.transaction.updateMany === 'function') {
            const updatedPending = await tx.transaction.updateMany({
              where: { id: pendingTx.id, status: 'PENDING', paymentId: null },
              data: {
                paymentId,
                amountCents: totalAmountCents,
                feeCents,
                status: 'APPROVED',
              },
            });
            if (updatedPending && updatedPending.count > 0) {
              return true;
            }
          }

          if (typeof tx.transaction.findUnique === 'function') {
            const existing = await tx.transaction.findUnique({
              where: { paymentId },
            });
            if (existing && existing.status === 'APPROVED') {
              return false;
            }
          }

          try {
            if (typeof tx.transaction.create === 'function') {
              await tx.transaction.create({
                data: {
                  jobId,
                  applicationId: appId,
                  amountCents: totalAmountCents,
                  feeCents,
                  status: 'APPROVED',
                  paymentId,
                },
              });
            } else {
              await tx.transaction.upsert({
                where: { paymentId },
                update: {
                  status: 'APPROVED',
                  amountCents: totalAmountCents,
                  feeCents,
                },
                create: {
                  jobId,
                  applicationId: appId,
                  amountCents: totalAmountCents,
                  feeCents,
                  status: 'APPROVED',
                  paymentId,
                },
              });
            }
            return true;
          } catch (err: any) {
            if (err?.code === 'P2002') {
              return false;
            }
            throw err;
          }
        };

        const transitioned =
          typeof this.prisma.$transaction === 'function'
            ? await this.prisma.$transaction((tx) => transitionApproval(tx))
            : await transitionApproval(this.prisma);

        if (!transitioned) {
          this.tracer
            ?.counter('hubb.payments.webhook_duplicate', {
              description: 'Duplicate approved Mercado Pago webhooks skipped',
            })
            .increment();
          this.logger.log(
            `[PaymentsWebhook] Payment ${paymentId} already approved concurrently. Skipping emit.`,
          );
          return { received: true, duplicate: true };
        }

        this.tracer
          ?.counter('hubb.payments.webhook_approved', {
            description: 'Approved Mercado Pago webhooks',
          })
          .increment();
        this.client.emit('application_approved', {
          jobId,
          appId,
          companyId: job.companyId,
        });
        this.logger.log(
          `[PaymentsWebhook] Approved payment for Job ${jobId}, App ${appId}. Emitted approval event.`,
        );
      }

      return { received: true };
    };

    return this.tracer
      ? this.tracer.createSpan('mercadopago.webhook.process', runWebhook)
      : runWebhook();
  }
}
