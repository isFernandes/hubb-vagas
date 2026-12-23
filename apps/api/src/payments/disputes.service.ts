import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../infra/prisma/prisma.service';
import { TransactionStatus } from '../infra/prisma/generated/client';
import { PaymentsService } from './payments.service';
import { parsePagination } from '../utils/pagination.util';

@Injectable()
export class DisputesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly paymentsService: PaymentsService,
  ) {}

  async getDisputes(page = 1, limit = 10, status?: string) {
    const { page: safePage, limit: safeLimit, skip, take } = parsePagination(
      page,
      limit,
      { defaultLimit: 10, maxLimit: 100 },
    );

    if (
      status &&
      !Object.values(TransactionStatus).includes(status as TransactionStatus)
    ) {
      throw new BadRequestException('Status de transação inválido.');
    }

    const where: any = status
      ? { status: status as TransactionStatus }
      : {
          OR: [
            { status: { in: ['DISPUTED', 'REFUNDED'] as TransactionStatus[] } },
            { reports: { some: { reportedTransactionId: { not: null } } } },
          ],
        };

    const [data, total] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        skip,
        take,
        include: {
          job: {
            include: {
              company: {
                select: { id: true, name: true, account_id: true },
              },
            },
          },
          application: {
            include: {
              user: {
                select: { id: true, name: true, account_id: true },
              },
            },
          },
          reports: {
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.transaction.count({ where }),
    ]);

    return { data, total, page: safePage, limit: safeLimit };
  }

  async createDispute(
    transactionId: string,
    reason: string,
    companyAccountId: string,
  ) {
    const transaction = await this.prisma.transaction.findUnique({
      where: { id: transactionId },
      include: { job: { include: { company: true } } },
    });

    if (!transaction) throw new NotFoundException('Transaction not found');
    if (transaction.status !== 'APPROVED') {
      throw new BadRequestException(
        'Somente transações aprovadas podem ser disputadas.',
      );
    }

    if (transaction.job.company.account_id !== companyAccountId) {
      throw new BadRequestException(
        'Apenas o criador da vaga pode abrir uma disputa.',
      );
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const updatedTx = await tx.transaction.update({
        where: { id: transactionId },
        data: { status: 'DISPUTED' },
      });

      await tx.report.create({
        data: {
          reporterId: companyAccountId,
          reportedJobId: transaction.jobId,
          reportedTransactionId: transactionId,
          type: 'OTHER',
          description: `Disputa financeira aberta para transação ${transactionId}. Motivo: ${reason}`,
        },
      });

      return updatedTx;
    });

    return result;
  }

  async resolveDispute(
    transactionId: string,
    action: 'REFUND' | 'RELEASE',
    adminId: string,
  ) {
    const transaction = await this.prisma.transaction.findUnique({
      where: { id: transactionId },
    });

    if (!transaction) throw new NotFoundException('Transaction not found');
    if (transaction.status !== 'DISPUTED') {
      throw new BadRequestException('Transação não está em disputa.');
    }

    let newStatus: TransactionStatus;

    if (action === 'REFUND') {
      if (transaction.paymentId) {
        await this.paymentsService.refundPayment(transaction.paymentId);
      }
      newStatus = 'REFUNDED';
    } else if (action === 'RELEASE') {
      newStatus = 'APPROVED';
    } else {
      throw new BadRequestException('Ação inválida. Use REFUND ou RELEASE.');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const updatedTx = await tx.transaction.update({
        where: { id: transactionId },
        data: { status: newStatus },
      });

      await tx.report.updateMany({
        where: {
          reportedTransactionId: transactionId,
          status: { in: ['PENDING', 'INVESTIGATING'] },
        },
        data: {
          status: 'RESOLVED',
          resolvedById: adminId,
          resolutionNotes: `Resolvido via ação administrativa financeira: ${action}`,
        },
      });

      return updatedTx;
    });

    return result;
  }
}
