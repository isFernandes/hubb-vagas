import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DisputesController } from './disputes.controller';

describe('DisputesController', () => {
  let controller: DisputesController;
  let disputesService: any;

  beforeEach(() => {
    disputesService = {
      createDispute: vi.fn().mockResolvedValue({ id: 'report-1' }),
      resolveDispute: vi.fn().mockResolvedValue({ status: 'RESOLVED' }),
    };
    controller = new DisputesController(disputesService);
  });

  it('should pass req.user.id when creating a dispute', async () => {
    await controller.createDispute(
      { user: { id: 'company-acc-1', role: 'COMPANY' } },
      { transactionId: 'tx-1', reason: 'Service issue' },
    );

    expect(disputesService.createDispute).toHaveBeenCalledWith(
      'tx-1',
      'Service issue',
      'company-acc-1',
    );
  });

  it('should pass req.user.id when resolving a dispute', async () => {
    await controller.resolveDispute(
      { user: { id: 'admin-acc-1', role: 'ADMIN' } },
      'tx-1',
      { action: 'REFUND' },
    );

    expect(disputesService.resolveDispute).toHaveBeenCalledWith(
      'tx-1',
      'REFUND',
      'admin-acc-1',
    );
  });
});
