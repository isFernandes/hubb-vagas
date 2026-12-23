import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const createDisputeSchema = z.object({
  transactionId: z.string().trim().min(1),
  reason: z.string().trim().min(10).max(1000),
});
export class CreateDisputeDto extends createZodDto(createDisputeSchema) {}

export const resolveDisputeSchema = z.object({
  action: z.enum(['REFUND', 'RELEASE']),
});
export class ResolveDisputeDto extends createZodDto(resolveDisputeSchema) {}
