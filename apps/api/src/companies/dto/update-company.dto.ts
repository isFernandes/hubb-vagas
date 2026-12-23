import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const updateCompanyProfileSchema = z.object({
  name: z.string().min(2, 'Nome é obrigatório').optional(),
  contact: z.string().optional(),
  cnpj: z
    .string()
    .optional()
    .superRefine((val, ctx) => {
      if (val && val.replace(/\D/g, '').length !== 14) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'CNPJ deve conter 14 dígitos',
        });
      }
    })
    .transform((v) => (v ? v.replace(/\D/g, '') : v)),
  avatarUrl: z
    .string()
    .max(500000, 'Avatar image is too large')
    .nullable()
    .optional(),
});

export class UpdateCompanyProfileDto extends createZodDto(
  updateCompanyProfileSchema,
) {}
export class UpdateCompanyDto extends createZodDto(
  updateCompanyProfileSchema,
) {}
