import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

export const authSchema = z.object({
  email: z
    .string()
    .email('Formato de e-mail inválido.')
    .min(1, 'O e-mail é obrigatório.'),
  password: z.string().min(1, 'A senha é obrigatória.'),
});

export class AuthDto extends createZodDto(authSchema) {}
