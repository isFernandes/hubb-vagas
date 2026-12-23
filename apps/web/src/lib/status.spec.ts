import { describe, it, expect } from 'vitest';
import {
  getJobStatus,
  getApplicationStatus,
  getAccountStatus,
  getRole,
  getTransactionStatus,
  getReportStatus,
  getReportType,
  applicationStatusOptions,
} from './status';

describe('status labels', () => {
  it('translates enums to PT-BR', () => {
    expect(getJobStatus('PUBLISHED').label).toBe('Publicada');
    expect(getJobStatus('CLOSED_HIRED').label).toBe('Encerrada (contratado)');
    expect(getApplicationStatus('REJECTED').label).toBe('Não selecionada');
    expect(getAccountStatus('BANNED').label).toBe('Banido');
    expect(getRole('COMPANY').label).toBe('Empresa');
    expect(getTransactionStatus('DISPUTED').label).toBe('Em disputa');
    expect(getReportStatus('INVESTIGATING').label).toBe('Investigando');
    expect(getReportType('NO_SHOW').label).toBe('Não comparecimento');
  });

  it('provides badge classes and falls back for unknown values', () => {
    expect(getJobStatus('PUBLISHED').badge).toContain('emerald');
    expect(getJobStatus('UNKNOWN').label).toBe('UNKNOWN');
    expect(getJobStatus(undefined).label).toBe('-');
    expect(getJobStatus('UNKNOWN').badge).toContain('slate');
  });

  it('exposes select options', () => {
    expect(applicationStatusOptions).toContainEqual({ value: 'APPROVED', label: 'Aprovada' });
  });
});
