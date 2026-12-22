import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import {
  MercadoPagoConfig,
  Preference,
  Payment,
  PaymentRefund,
} from 'mercadopago';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private client: MercadoPagoConfig;

  constructor() {
    this.client = new MercadoPagoConfig({
      accessToken: process.env.MP_ACCESS_TOKEN || '',
    });
  }

  async createPreference(
    jobId: string,
    appId: string,
    price: number,
  ): Promise<string> {
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    const apiUrl = process.env.API_URL || 'http://localhost:3000';

    try {
      const preference = new Preference(this.client);
      const result = await preference.create({
        body: {
          items: [
            {
              id: `${jobId}:${appId}`,
              title: 'Contratação de Candidato',
              quantity: 1,
              unit_price: price,
            },
          ],
          payment_methods: { excluded_payment_types: [{ id: 'ticket' }] },
          back_urls: {
            success: `${frontendUrl}/dashboard?payment=success`,
            failure: `${frontendUrl}/dashboard?payment=failure`,
          },
          notification_url: `${apiUrl}/payments/webhooks/mercadopago`,
          auto_return: 'approved',
          external_reference: `${jobId}:${appId}`,
        },
      });
      return result.init_point!;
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
    if (!process.env.MP_ACCESS_TOKEN || !paymentId) {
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
