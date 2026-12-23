import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { AccountStatus, ReportStatus } from '../../infra/prisma/generated/client';

export const updateUserStatusSchema = z.object({
  status: z.nativeEnum(AccountStatus),
  reason: z.string().trim().min(1, 'O motivo é obrigatório').max(500),
});
export class UpdateUserStatusDto extends createZodDto(updateUserStatusSchema) {}

export const resolveReportSchema = z.object({
  status: z.nativeEnum(ReportStatus),
  notes: z.string().max(1000).optional(),
});
export class ResolveReportDto extends createZodDto(resolveReportSchema) {}

export const updateSettingsSchema = z.object({
  platformFeePercentage: z.number().min(0).max(100),
  minimumJobPriceCents: z.number().int().min(0),
});
export class UpdateSettingsDto extends createZodDto(updateSettingsSchema) {}

export const createAdminSchema = z.object({
  email: z.string().email(),
  passwordPlain: z.string().min(8),
});
export class CreateAdminDto extends createZodDto(createAdminSchema) {}

export const updateAdminProfileSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  avatarUrl: z.string().nullable().optional(),
});
export class UpdateAdminProfileDto extends createZodDto(
  updateAdminProfileSchema,
) {}
