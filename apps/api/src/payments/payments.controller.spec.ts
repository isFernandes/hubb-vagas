import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { createHmac } from 'crypto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PrismaService } from '../infra/prisma/prisma.service';
import { Role } from '../decorators/role.enum';

describe('PaymentsController', () => {
  let controller: PaymentsController;
  let paymentsService: PaymentsService;
  let prismaService: PrismaService;
  let rmqClientEmit: any;

  beforeEach(async () => {
    rmqClientEmit = vi.fn();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PaymentsController],
      providers: [
        {
          provide: PaymentsService,
          useValue: {
            verifyPayment: vi.fn(),
          },
        },
        {
          provide: PrismaService,
          useValue: {
            job: {
              findUnique: vi.fn(),
            },
            application: {
              findFirst: vi.fn().mockResolvedValue({ id: 'app-456', jobId: 'job-123' }),
            },
            globalConfig: {
              findFirst: vi.fn(),
            },
            transaction: {
              upsert: vi.fn(),
              create: vi.fn(),
              findUnique: vi.fn().mockResolvedValue(null),
              findFirst: vi.fn().mockResolvedValue(null),
              update: vi.fn(),
              updateMany: vi.fn().mockResolvedValue({ count: 0 }),
            },
            $transaction: vi.fn((fn: any) =>
              fn({
                transaction: prismaService.transaction,
              }),
            ),
          },
        },
        {
          provide: 'RMQ_CLIENT',
          useValue: {
            emit: rmqClientEmit,
          },
        },
      ],
    }).compile();

    controller = module.get<PaymentsController>(PaymentsController);
    paymentsService = module.get<PaymentsService>(PaymentsService);
    prismaService = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('handleWebhook', () => {
    it('should emit application_approved event when payment is approved', async () => {
      const webhookBody = {
        type: 'payment',
        data: { id: 'payment-123' },
      };

      vi.spyOn(paymentsService, 'verifyPayment').mockResolvedValue({
        approved: true,
        jobId: 'job-123',
        appId: 'app-456',
        amountCents: 10000,
        status: 'approved',
      });

      vi.spyOn(prismaService.job, 'findUnique').mockResolvedValue({
        id: 'job-123',
        companyId: 'company-789',
      } as any);

      const result = await controller.handleWebhook(webhookBody);

      expect(paymentsService.verifyPayment).toHaveBeenCalledWith('payment-123');
      expect(prismaService.job.findUnique).toHaveBeenCalledWith({
        where: { id: 'job-123' },
      });
      expect(rmqClientEmit).toHaveBeenCalledWith('application_approved', {
        jobId: 'job-123',
        appId: 'app-456',
        companyId: 'company-789',
      });
      expect(result).toEqual({ received: true });
    });

    it('should create a Transaction entry with correct fee calculations upon webhook approval', async () => {
      const webhookBody = {
        type: 'payment',
        data: { id: 'payment-123' },
      };

      vi.spyOn(paymentsService, 'verifyPayment').mockResolvedValue({
        approved: true,
        jobId: 'job-123',
        appId: 'app-456',
        amountCents: 10000,
        status: 'approved',
      });

      vi.spyOn(prismaService.job, 'findUnique').mockResolvedValue({
        id: 'job-123',
        companyId: 'company-789',
        paymentAmountCents: 10000,
      } as any);

      vi.spyOn(prismaService.globalConfig, 'findFirst').mockResolvedValue({
        platformFeePercentage: 15.0,
      } as any);

      const result = await controller.handleWebhook(webhookBody);

      expect(prismaService.transaction.create).toHaveBeenCalledWith({
        data: {
          jobId: 'job-123',
          applicationId: 'app-456',
          amountCents: 10000,
          feeCents: 1500,
          status: 'APPROVED',
          paymentId: 'payment-123',
        },
      });
      expect(result).toEqual({ received: true });
    });

    it('should mark transaction as PENDING without emitting approval when payment is pending', async () => {
      vi.spyOn(paymentsService, 'verifyPayment').mockResolvedValue({
        approved: false,
        jobId: 'job-123',
        appId: 'app-456',
        amountCents: 10000,
        status: 'pending',
      });
      vi.spyOn(prismaService.job, 'findUnique').mockResolvedValue({
        id: 'job-123',
        companyId: 'company-789',
        paymentAmountCents: 10000,
      } as any);

      const result = await controller.handleWebhook({
        type: 'payment',
        data: { id: 'payment-pend-1' },
      });

      expect(rmqClientEmit).not.toHaveBeenCalled();
      expect(result).toEqual({ received: true, status: 'PENDING' });
    });

    it('should mark transaction as REFUNDED when webhook reports refunded', async () => {
      vi.spyOn(paymentsService, 'verifyPayment').mockResolvedValue({
        approved: false,
        jobId: 'job-123',
        appId: 'app-456',
        amountCents: 10000,
        status: 'refunded',
      });

      const result = await controller.handleWebhook({
        type: 'payment',
        data: { id: 'payment-ref-1' },
      });

      expect(prismaService.transaction.updateMany).toHaveBeenCalledWith({
        where: { paymentId: 'payment-ref-1' },
        data: { status: 'REFUNDED' },
      });
      expect(result).toEqual({ received: true, status: 'REFUNDED' });
    });

    it('should ignore rejected payments without emitting approval', async () => {
      vi.spyOn(paymentsService, 'verifyPayment').mockResolvedValue({
        approved: false,
        jobId: 'job-123',
        appId: 'app-456',
        amountCents: 10000,
        status: 'rejected',
      });

      const result = await controller.handleWebhook({
        type: 'payment',
        data: { id: 'payment-rej-1' },
      });

      expect(rmqClientEmit).not.toHaveBeenCalled();
      expect(result).toEqual({ received: true, status: 'rejected' });
    });

    it('should skip duplicate approved webhook without re-emitting application_approved', async () => {
      vi.spyOn(prismaService.transaction, 'findUnique').mockResolvedValue({
        id: 'tx-1',
        paymentId: 'payment-123',
        status: 'APPROVED',
      } as any);

      const result = await controller.handleWebhook({
        type: 'payment',
        data: { id: 'payment-123' },
      });

      expect(paymentsService.verifyPayment).not.toHaveBeenCalled();
      expect(rmqClientEmit).not.toHaveBeenCalled();
      expect(result).toEqual({ received: true, duplicate: true });
    });

    it('should not emit application_approved when payment verification fails', async () => {
      const webhookBody = {
        type: 'payment',
        data: { id: 'payment-123' },
      };

      vi.spyOn(paymentsService, 'verifyPayment').mockResolvedValue(null);

      const result = await controller.handleWebhook(webhookBody);

      expect(paymentsService.verifyPayment).toHaveBeenCalledWith('payment-123');
      expect(rmqClientEmit).not.toHaveBeenCalled();
      expect(result).toEqual({ received: true });
    });

    it('should ignore non-payment webhook events', async () => {
      const webhookBody = {
        type: 'subscription',
        data: { id: 'sub-123' },
      };

      const result = await controller.handleWebhook(webhookBody);

      expect(paymentsService.verifyPayment).not.toHaveBeenCalled();
      expect(rmqClientEmit).not.toHaveBeenCalled();
      expect(result).toEqual({ received: true });
    });

    it('should reject webhook with stale timestamp (>5 min)', async () => {
      const originalSecret = process.env.MP_WEBHOOK_SECRET;
      process.env.MP_WEBHOOK_SECRET = 'test-secret';
      try {
        const staleTs = Math.floor(Date.now() / 1000) - 600;
        const manifest = `id:payment-123;request-id:req-1;ts:${staleTs};`;
        const v1 = createHmac('sha256', 'test-secret')
          .update(manifest)
          .digest('hex');

        await expect(
          controller.handleWebhook(
            { type: 'payment', data: { id: 'payment-123' } },
            `ts=${staleTs},v1=${v1}`,
            'req-1',
          ),
        ).rejects.toThrow(UnauthorizedException);
      } finally {
        if (originalSecret === undefined) delete process.env.MP_WEBHOOK_SECRET;
        else process.env.MP_WEBHOOK_SECRET = originalSecret;
      }
    });

    it('should not approve payment when amount is below job.paymentAmountCents', async () => {
      vi.spyOn(paymentsService, 'verifyPayment').mockResolvedValue({
        approved: true,
        jobId: 'job-123',
        appId: 'app-456',
        amountCents: 5000,
        status: 'approved',
      });
      vi.spyOn(prismaService.job, 'findUnique').mockResolvedValue({
        id: 'job-123',
        companyId: 'company-789',
        paymentAmountCents: 10000,
      } as any);

      const result = await controller.handleWebhook({
        type: 'payment',
        data: { id: 'payment-low-1' },
      });

      expect(rmqClientEmit).not.toHaveBeenCalled();
      expect(result).toEqual({ received: true, status: 'AMOUNT_MISMATCH' });
    });

    it('should prevent duplicate emit when concurrent create hits P2002', async () => {
      vi.spyOn(paymentsService, 'verifyPayment').mockResolvedValue({
        approved: true,
        jobId: 'job-123',
        appId: 'app-456',
        amountCents: 10000,
        status: 'approved',
      });
      vi.spyOn(prismaService.job, 'findUnique').mockResolvedValue({
        id: 'job-123',
        companyId: 'company-789',
        paymentAmountCents: 10000,
      } as any);
      vi.spyOn(prismaService.transaction, 'create').mockRejectedValue({
        code: 'P2002',
      });

      const result = await controller.handleWebhook({
        type: 'payment',
        data: { id: 'payment-race-1' },
      });

      expect(rmqClientEmit).not.toHaveBeenCalled();
      expect(result).toEqual({ received: true, duplicate: true });
    });
  });

  describe('confirmPayment', () => {
    it('should forbid a company from confirming another company payment', async () => {
      vi.spyOn(paymentsService, 'verifyPayment').mockResolvedValue({
        approved: true,
        jobId: 'job-123',
        appId: 'app-456',
        amountCents: 10000,
        status: 'approved',
      });
      vi.spyOn(prismaService.job, 'findUnique').mockResolvedValue({
        id: 'job-123',
        companyId: 'other-company',
        paymentAmountCents: 10000,
      } as any);

      await expect(
        controller.confirmPayment(
          { paymentId: 'payment-123' },
          { user: { role: Role.Company, profileId: 'company-1' } },
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
