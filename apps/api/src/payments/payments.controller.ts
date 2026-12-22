import {
  Controller,
  Post,
  Body,
  HttpCode,
  Inject,
  Headers,
  UnauthorizedException,
  Logger,
  Optional,
} from '@nestjs/common';
import { Objective, TracerService } from '@nestjs/observe';
import { createHmac, timingSafeEqual } from 'crypto';
import { PaymentsService } from './payments.service';
import { PrismaService } from '../infra/prisma/prisma.service';
import { ClientProxy } from '@nestjs/microservices';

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
      return true;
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

      const runWebhook = async (span?: {
        addTags: (tags: Record<string, string | number | boolean>) => unknown;
      }) => {
        span?.addTags({ paymentId });

        if (!this.verifyWebhookSignature(paymentId, xSignature, xRequestId)) {
          throw new UnauthorizedException('Assinatura do webhook inválida.');
        }

        if (typeof this.prisma.transaction.findUnique === 'function') {
          const existingTx = await this.prisma.transaction.findUnique({
            where: { paymentId },
          });
          if (existingTx && existingTx.status === 'APPROVED') {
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

        const paymentInfo = await this.paymentsService.verifyPayment(
          body.data.id,
        );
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
              update: { status: 'PENDING', amountCents: totalAmountCents, feeCents },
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
          const pendingTx =
            typeof this.prisma.transaction.findFirst === 'function'
              ? await this.prisma.transaction.findFirst({
                  where: {
                    jobId,
                    applicationId: appId,
                    status: 'PENDING',
                    paymentId: null,
                  },
                })
              : null;

          if (pendingTx && typeof this.prisma.transaction.update === 'function') {
            await this.prisma.transaction.update({
              where: { id: pendingTx.id },
              data: {
                paymentId,
                amountCents: totalAmountCents,
                feeCents,
                status: 'APPROVED',
              },
            });
          } else {
            await this.prisma.transaction.upsert({
              where: { paymentId },
              update: { status: 'APPROVED', amountCents: totalAmountCents, feeCents },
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
    return { received: true };
  }
}
