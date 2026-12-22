import {
  Controller,
  Post,
  Body,
  HttpCode,
  Inject,
  Headers,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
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

      // Idempotency check BEFORE calling MP or re-emitting application_approved
      if (typeof this.prisma.transaction.findUnique === 'function') {
        const existingTx = await this.prisma.transaction.findUnique({
          where: { paymentId },
        });
        if (existingTx && existingTx.status === 'APPROVED') {
          this.logger.log(
            `[PaymentsWebhook] Duplicate approved webhook for payment ${paymentId}. Skipping.`,
          );
          return { received: true, duplicate: true };
        }
      }

      const paymentInfo = await this.paymentsService.verifyPayment(
        body.data.id,
      );
      if (paymentInfo && paymentInfo.approved) {
        const { jobId, appId } = paymentInfo;

        const job = await this.prisma.job.findUnique({
          where: { id: jobId },
        });

        if (job) {
          const config = await this.prisma.globalConfig.findFirst();
          const feePct = config ? config.platformFeePercentage : 10.0;
          const totalAmountCents =
            paymentInfo.amountCents > 0
              ? paymentInfo.amountCents
              : job.paymentAmountCents;
          const feeCents = Math.round((totalAmountCents * feePct) / 100);

          await this.prisma.transaction.upsert({
            where: { paymentId },
            update: {},
            create: {
              jobId,
              applicationId: appId,
              amountCents: totalAmountCents,
              feeCents,
              status: 'APPROVED',
              paymentId,
            },
          });

          this.client.emit('application_approved', {
            jobId,
            appId,
            companyId: job.companyId,
          });
          this.logger.log(
            `[PaymentsWebhook] Approved payment for Job ${jobId}, App ${appId}. Emitted approval event.`,
          );
        }
      }
    }
    return { received: true };
  }
}
