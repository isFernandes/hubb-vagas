import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const submitReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(1000).optional(),
});
export class SubmitReviewDto extends createZodDto(submitReviewSchema) {}
