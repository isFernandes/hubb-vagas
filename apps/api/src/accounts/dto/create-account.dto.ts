import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

export const isValidCPF = (cpf: string) => {
  cpf = cpf.replace(/[^\d]+/g, '');
  if (cpf.length !== 11 || !!cpf.match(/(\d)\1{10}/)) return false;
  const cpfDigits = cpf.split('').map((el) => +el);
  const rest = (count: number) =>
    ((cpfDigits
      .slice(0, count - 12)
      .reduce((soma, el, index) => soma + el * (count - index), 0) *
      10) %
      11) %
    10;
  return rest(10) === cpfDigits[9] && rest(11) === cpfDigits[10];
};

export const CreateAccountSchema = z
  .object({
    email: z.string().email(),
    password: z.string().min(8),
    role: z.enum(['USER', 'COMPANY']),
    // Profile name (required for both USER and COMPANY)
    name: z.string().min(2, 'Nome é obrigatório'),
    // User profile fields
    bio: z.string().optional(),
    // Company profile fields
    cnpj: z
      .string()
      .optional()
      .transform((v) => (v ? v.replace(/\D/g, '') : v)),
    contact: z.string().optional(),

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
  })
  .superRefine((data, ctx) => {
    if (data.role === 'USER' && !data.cpf) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'CPF é obrigatório para Candidatos',
        path: ['cpf'],
      });
    }
    if (data.role === 'COMPANY') {
      const cleanCnpj = (data.cnpj || '').replace(/\D/g, '');
      if (cleanCnpj.length !== 14) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'CNPJ é obrigatório e deve conter 14 dígitos',
          path: ['cnpj'],
        });
      }
      if (data.contact === undefined) {
        data.contact = '';
      }
    }
  });

export class CreateAccountDto extends createZodDto(CreateAccountSchema) {}
