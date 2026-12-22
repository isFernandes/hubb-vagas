import { Injectable, BadRequestException, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TracerService } from '@nestjs/observe';
import {
  MercadoPagoConfig,
  Preference,
  Payment,
  PaymentRefund,
} from 'mercadopago';

export interface PreferenceResult {
  preferenceId: string;
  init_point: string;
  sandbox_init_point: string;
  checkoutUrl: string;
  publicKey: string;
  sandbox: boolean;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private client: MercadoPagoConfig;

  constructor(
    @Optional() private readonly configService?: ConfigService,
    @Optional() private readonly tracer?: TracerService,
  ) {
    this.client = new MercadoPagoConfig({
      accessToken: this.getEnv('MP_ACCESS_TOKEN') || '',
    });
  }

  private getEnv(key: string): string | undefined {
    return this.configService?.get<string>(key) ?? process.env[key];
  }

  isSandbox(): boolean {
    const token = this.getEnv('MP_ACCESS_TOKEN') || '';
    const flag = (this.getEnv('MP_SANDBOX') || '').toLowerCase();
    if (flag === 'true') return true;
    if (flag === 'false') return false;
    return token.startsWith('TEST-');
  }

  async createPreference(
    jobId: string,
    appId: string,
    price: number,
    jobTitle?: string,
  ): Promise<PreferenceResult> {
    const frontendUrl = this.getEnv('FRONTEND_URL') || 'http://localhost:5173';
    const apiUrl = this.getEnv('API_URL') || 'http://localhost:3000';
    const sandbox = this.isSandbox();
    const publicKey = this.getEnv('MP_PUBLIC_KEY') || '';

    const body: any = {
      items: [
        {
          id: `${jobId}:${appId}`,
          title: jobTitle
            ? `Contratação: ${jobTitle}`
            : 'Contratação de Candidato',
          quantity: 1,
          unit_price: price,
        },
      ],
      payment_methods: { excluded_payment_types: [{ id: 'ticket' }] },
      back_urls: {
        success: `${frontendUrl}/dashboard?payment=success`,
        failure: `${frontendUrl}/dashboard?payment=failure`,
        pending: `${frontendUrl}/dashboard?payment=pending`,
      },
      external_reference: `${jobId}:${appId}`,
    };

    if (frontendUrl.startsWith('https://')) {
      body.auto_return = 'approved';
    }

    if (apiUrl.startsWith('https://')) {
      body.notification_url = `${apiUrl}/payments/webhooks/mercadopago`;
    }

    const runCreate = async (span?: {
      addTags: (tags: Record<string, string | number | boolean>) => unknown;
    }) => {
      span?.addTags({ jobId, sandbox: String(sandbox) });
      const preference = new Preference(this.client);
      const result = await preference.create({ body });
      const initPoint = result.init_point || '';
      const sandboxInitPoint = result.sandbox_init_point || initPoint;

      this.tracer
        ?.counter('hubb.payments.preferences_created', {
          description: 'Mercado Pago checkout preferences created',
        })
        .increment();

      return {
        preferenceId: result.id || '',
        init_point: initPoint,
        sandbox_init_point: sandboxInitPoint,
        checkoutUrl: sandbox ? sandboxInitPoint : initPoint,
        publicKey,
        sandbox,
      };
    };

    try {
      return await (this.tracer
        ? this.tracer.createSpan('mercadopago.create_preference', runCreate)
        : runCreate());
    } catch (e: any) {
      this.logger.error(
        `[MercadoPago] Error creating preference: ${e?.message || e}`,
      );
      throw new BadRequestException(
        'Falha na integração com MercadoPago. Verifique as credenciais.',
      );
    }
  }

  async verifyPayment(paymentId: string): Promise<{
    approved: boolean;
    jobId: string;
    appId: string;
    amountCents: number;
    status: string;
  } | null> {
    try {
      const payment = new Payment(this.client);
      const data = await payment.get({ id: paymentId });
      const approved = data.status === 'approved';
      const externalRef = data.external_reference || '';
      const [jobId, appId] = externalRef.split(':');

      if (!jobId || !appId) {
        return null;
      }

      return {
        approved,
        jobId,
        appId,
        amountCents: Math.round((data.transaction_amount || 0) * 100),
        status: data.status || 'unknown',
      };
    } catch (error) {
      this.logger.error(
        '[MercadoPago] Error verifying payment',
        (error as Error)?.stack,
      );
      return null;
    }
  }

  async refundPayment(paymentId: string): Promise<void> {
    const accessToken = this.getEnv('MP_ACCESS_TOKEN');
    if (!accessToken || !paymentId) {
      this.logger.warn(
        `[MercadoPago] Skipping live refund for payment ${paymentId} (missing MP_ACCESS_TOKEN or paymentId).`,
      );
      return;
    }

    try {
      const refund = new PaymentRefund(this.client);
      await refund.create({ payment_id: paymentId });
    } catch (e: any) {
      this.logger.error(
        `[MercadoPago] Error refunding payment ${paymentId}: ${e?.message || e}`,
      );
      throw new BadRequestException(
        'Falha ao processar estorno no MercadoPago.',
      );
    }
  }
}
