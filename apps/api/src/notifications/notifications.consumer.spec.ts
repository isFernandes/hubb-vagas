import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotificationsConsumer } from './notifications.consumer';

describe('NotificationsConsumer', () => {
  let consumer: NotificationsConsumer;
  let mailerService: any;
  let prisma: any;

  beforeEach(() => {
    mailerService = {
      sendMail: vi.fn().mockResolvedValue(undefined),
    };
    prisma = {
      user: { findUnique: vi.fn() },
      job: { findUnique: vi.fn() },
    };
    consumer = new NotificationsConsumer(mailerService, prisma);
  });

  it('should email real candidate and company on application_created', async () => {
    prisma.user.findUnique.mockResolvedValue({
      account: { email: 'alice@example.com' },
    });
    prisma.job.findUnique.mockResolvedValue({
      title: 'Frontend Dev',
      company: { account: { email: 'hr@acme.com' } },
    });

    await consumer.handleApplicationCreated({
      applicationId: 'app-1',
      jobId: 'job-1',
      userId: 'user-1',
    });

    expect(mailerService.sendMail).toHaveBeenCalledTimes(2);
    expect(mailerService.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'alice@example.com' }),
    );
    expect(mailerService.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'hr@acme.com' }),
    );
  });

  it('should send conflict message when application_rejected reason is CONFLICT', async () => {
    await consumer.handleApplicationRejected({
      email: 'alice@example.com',
      jobTitle: 'Bartender',
      companyName: 'Bar X',
      reason: 'CONFLICT',
    });

    expect(mailerService.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'alice@example.com',
        text: expect.stringContaining('mesmo horário'),
      }),
    );
  });

  it('should notify both company and candidate on standby promotion', async () => {
    await consumer.handleStandbyPromoted({
      companyEmail: 'hr@acme.com',
      candidateEmail: 'bob@example.com',
      jobId: 'job-1',
      jobTitle: 'Garçom',
      applicationId: 'app-2',
    });

    expect(mailerService.sendMail).toHaveBeenCalledTimes(2);
  });
});
