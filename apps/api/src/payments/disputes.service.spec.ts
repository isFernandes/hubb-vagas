import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { DisputesService } from './disputes.service';

describe('DisputesService', () => {
  let service: DisputesService;
  let prisma: any;
  let paymentsService: any;

  beforeEach(() => {
    prisma = {
      $transaction: vi.fn(async (fn: any) => fn(prisma)),
      transaction: {
        findUnique: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
        update: vi.fn(),
      },
      report: {
        create: vi.fn(),
        updateMany: vi.fn(),
      },
    };
    paymentsService = {
      refundPayment: vi.fn().mockResolvedValue(undefined),
    };
    service = new DisputesService(prisma, paymentsService);
  });

  it('should call MercadoPago refund and resolve all open reports on REFUND', async () => {
    prisma.transaction.findUnique.mockResolvedValue({
      id: 'tx-1',
      status: 'DISPUTED',
      paymentId: 'mp-pay-1',
    });
    prisma.transaction.update.mockResolvedValue({ id: 'tx-1', status: 'REFUNDED' });

    const res = await service.resolveDispute('tx-1', 'REFUND', 'admin-1');

    expect(paymentsService.refundPayment).toHaveBeenCalledWith('mp-pay-1');
    expect(prisma.report.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          reportedTransactionId: 'tx-1',
          status: { in: ['PENDING', 'INVESTIGATING'] },
        },
      }),
    );
    expect(res.status).toBe('REFUNDED');
  });

  it('should reject resolving a non-disputed transaction', async () => {
    prisma.transaction.findUnique.mockResolvedValue({
      id: 'tx-1',
      status: 'APPROVED',
    });

    await expect(
      service.resolveDispute('tx-1', 'RELEASE', 'admin-1'),
    ).rejects.toThrow(BadRequestException);
  });
});
