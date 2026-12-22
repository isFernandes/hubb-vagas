import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PaymentsService } from './payments.service';

const createMock = vi.fn().mockResolvedValue({
  id: 'pref-123',
  init_point: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-123',
  sandbox_init_point:
    'https://sandbox.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-123',
});

vi.mock('mercadopago', () => ({
  MercadoPagoConfig: vi.fn(),
  Preference: vi.fn().mockImplementation(function () {
    return { create: createMock };
  }),
  Payment: vi.fn(),
  PaymentRefund: vi.fn(),
}));

describe('PaymentsService', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.MP_ACCESS_TOKEN = 'TEST-fake-token';
    process.env.MP_PUBLIC_KEY = 'TEST-fake-public-key';
    process.env.FRONTEND_URL = 'http://localhost:5173';
    process.env.API_URL = 'http://localhost:3000';
    delete process.env.MP_SANDBOX;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('should create preference with pending back_url, sandbox URL, and omit auto_return on HTTP localhost', async () => {
    const service = new PaymentsService();
    const res = await service.createPreference('job-1', 'app-1', 150, 'Garçom');

    expect(res.preferenceId).toBe('pref-123');
    expect(res.sandbox).toBe(true);
    expect(res.checkoutUrl).toBe(
      'https://sandbox.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-123',
    );
    expect(res.publicKey).toBe('TEST-fake-public-key');

    const sentBody = createMock.mock.calls[0][0].body;
    expect(sentBody.back_urls.pending).toBe(
      'http://localhost:5173/dashboard?payment=pending',
    );
    expect(sentBody.auto_return).toBeUndefined();
    expect(sentBody.notification_url).toBeUndefined();
  });

  it('should include auto_return and notification_url when URLs are HTTPS', async () => {
    process.env.FRONTEND_URL = 'https://hubbvagas.com';
    process.env.API_URL = 'https://api.hubbvagas.com';
    const service = new PaymentsService();

    await service.createPreference('job-2', 'app-2', 200);

    const sentBody = createMock.mock.calls[0][0].body;
    expect(sentBody.auto_return).toBe('approved');
    expect(sentBody.notification_url).toBe(
      'https://api.hubbvagas.com/payments/webhooks/mercadopago',
    );
  });
});
