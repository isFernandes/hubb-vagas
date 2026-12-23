import { describe, it, expect } from 'vitest';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  maskCpf,
  maskCnpj,
  onlyDigits,
} from './formatters';

describe('formatters', () => {
  it('formats cents as BRL currency', () => {
    expect(formatCurrency(12345).replace(/\s/g, ' ')).toBe('R$ 123,45');
    expect(formatCurrency(0).replace(/\s/g, ' ')).toBe('R$ 0,00');
    expect(formatCurrency(null).replace(/\s/g, ' ')).toBe('R$ 0,00');
  });

  it('formats dates in pt-BR', () => {
    expect(formatDate('2026-03-05T12:00:00.000Z')).toBe('05/03/2026');
    expect(formatDateTime('2026-03-05T12:00:00.000Z')).toMatch(/^05\/03\/2026/);
  });

  it('returns a dash for invalid dates', () => {
    expect(formatDate(undefined)).toBe('-');
    expect(formatDate('not-a-date')).toBe('-');
    expect(formatDateTime(null)).toBe('-');
  });

  it('masks CPF progressively', () => {
    expect(maskCpf('123')).toBe('123');
    expect(maskCpf('1234')).toBe('123.4');
    expect(maskCpf('12345678901')).toBe('123.456.789-01');
    expect(maskCpf('123.456.789-01999')).toBe('123.456.789-01');
  });

  it('masks CNPJ progressively', () => {
    expect(maskCnpj('12')).toBe('12');
    expect(maskCnpj('12345')).toBe('12.345');
    expect(maskCnpj('12345678000195')).toBe('12.345.678/0001-95');
  });

  it('strips non digits', () => {
    expect(onlyDigits('12.345-6')).toBe('123456');
    expect(onlyDigits(null)).toBe('');
  });
});
