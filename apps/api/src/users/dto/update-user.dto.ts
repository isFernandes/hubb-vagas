import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { isValidCPF } from '../../accounts/dto/create-account.dto';

export const updateUserProfileSchema = z.object({
  name: z.string().min(2, 'Nome é obrigatório').optional(),
  bio: z.string().optional(),
  cpf: z
    .string()
    .optional()
    .superRefine((val, ctx) => {
      if (val && !isValidCPF(val)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'CPF inválido',
        });
      }
    })
    .transform((v) => (v ? v.replace(/\D/g, '') : v)),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  avatarUrl: z
    .string()
    .max(500000, 'Avatar image is too large')
    .nullable()
    .optional(),
});

export class UpdateUserProfileDto extends createZodDto(
  updateUserProfileSchema,
) {}
export class UpdateUserDto extends createZodDto(updateUserProfileSchema) {}
