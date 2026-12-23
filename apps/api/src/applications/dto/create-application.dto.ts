import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const createApplicationSchema = z.object({
  jobId: z.string().uuid(),
});

export class CreateApplicationDto extends createZodDto(
  createApplicationSchema,
) {}
