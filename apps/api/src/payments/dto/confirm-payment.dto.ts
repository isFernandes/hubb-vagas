import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const confirmPaymentSchema = z.object({
  paymentId: z.string().trim().min(1, 'paymentId é obrigatório'),
});

export class ConfirmPaymentDto extends createZodDto(confirmPaymentSchema) {}
