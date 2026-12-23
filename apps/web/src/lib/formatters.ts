const LOCALE = 'pt-BR';

type DateInput = string | number | Date | null | undefined;

function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function onlyDigits(value: string | null | undefined): string {
  return (value ?? '').replace(/\D/g, '');
}

/** Formata um valor em centavos como moeda BRL. */
export function formatCurrency(cents: number | null | undefined): string {
  return ((cents ?? 0) / 100).toLocaleString(LOCALE, {
    style: 'currency',
    currency: 'BRL',
  });
}

export function formatDate(date: DateInput): string {
  const parsed = toDate(date);
  return parsed ? parsed.toLocaleDateString(LOCALE) : '-';
}

export function formatDateTime(date: DateInput): string {
  const parsed = toDate(date);
  return parsed ? parsed.toLocaleString(LOCALE) : '-';
}

/** Máscara progressiva de CPF: 000.000.000-00 */
export function maskCpf(value: string | null | undefined): string {
  const digits = onlyDigits(value).slice(0, 11);
  return digits
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/^(\d{3})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3-$4');
}

/** Máscara progressiva de CNPJ: 00.000.000/0000-00 */
export function maskCnpj(value: string | null | undefined): string {
  const digits = onlyDigits(value).slice(0, 14);
  return digits
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/^(\d{2})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3/$4')
    .replace(/^(\d{2})\.(\d{3})\.(\d{3})\/(\d{4})(\d)/, '$1.$2.$3/$4-$5');
}
