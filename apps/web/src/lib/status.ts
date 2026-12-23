export interface StatusMeta {
  label: string;
  /** Classes de badge (tema escuro slate/indigo). */
  badge: string;
}

const tone = {
  neutral: 'bg-slate-500/15 text-slate-300 border border-slate-500/30',
  success: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30',
  warning: 'bg-amber-500/15 text-amber-300 border border-amber-500/30',
  danger: 'bg-red-500/15 text-red-300 border border-red-500/30',
  info: 'bg-sky-500/15 text-sky-300 border border-sky-500/30',
  accent: 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30',
} as const;

function createLookup(map: Record<string, StatusMeta>) {
  return (value: string | null | undefined): StatusMeta => {
    const key = String(value ?? '');
    return map[key] ?? { label: key || '-', badge: tone.neutral };
  };
}

const jobStatusMap: Record<string, StatusMeta> = {
  DRAFT: { label: 'Rascunho', badge: tone.neutral },
  PUBLISHED: { label: 'Publicada', badge: tone.success },
  CLOSED_EXPIRED: { label: 'Encerrada (expirada)', badge: tone.warning },
  CLOSED_HIRED: { label: 'Encerrada (contratado)', badge: tone.accent },
};

const applicationStatusMap: Record<string, StatusMeta> = {
  APPLIED: { label: 'Candidatura enviada', badge: tone.info },
  SCREENING: { label: 'Em triagem', badge: tone.warning },
  APPROVED: { label: 'Aprovada', badge: tone.success },
  REJECTED: { label: 'Não selecionada', badge: tone.danger },
  STANDBY: { label: 'Em espera', badge: tone.accent },
  CANCELLED: { label: 'Cancelada', badge: tone.neutral },
};

const accountStatusMap: Record<string, StatusMeta> = {
  ACTIVE: { label: 'Ativo', badge: tone.success },
  SUSPENDED: { label: 'Suspenso', badge: tone.warning },
  BANNED: { label: 'Banido', badge: tone.danger },
};

const roleMap: Record<string, StatusMeta> = {
  USER: { label: 'Candidato', badge: tone.info },
  COMPANY: { label: 'Empresa', badge: tone.accent },
  ADMIN: { label: 'Administrador', badge: tone.warning },
};

const transactionStatusMap: Record<string, StatusMeta> = {
  PENDING: { label: 'Pendente', badge: tone.warning },
  APPROVED: { label: 'Aprovada', badge: tone.success },
  REFUNDED: { label: 'Reembolsada', badge: tone.neutral },
  DISPUTED: { label: 'Em disputa', badge: tone.danger },
};

const reportStatusMap: Record<string, StatusMeta> = {
  PENDING: { label: 'Pendente', badge: tone.warning },
  INVESTIGATING: { label: 'Investigando', badge: tone.info },
  RESOLVED: { label: 'Resolvido', badge: tone.success },
  DISMISSED: { label: 'Descartado', badge: tone.neutral },
};

const reportTypeMap: Record<string, StatusMeta> = {
  FAKE_JOB: { label: 'Vaga falsa', badge: tone.danger },
  NO_SHOW: { label: 'Não comparecimento', badge: tone.warning },
  HARASSMENT: { label: 'Assédio', badge: tone.danger },
  OTHER: { label: 'Outro', badge: tone.neutral },
};

export const getJobStatus = createLookup(jobStatusMap);
export const getApplicationStatus = createLookup(applicationStatusMap);
export const getAccountStatus = createLookup(accountStatusMap);
export const getRole = createLookup(roleMap);
export const getTransactionStatus = createLookup(transactionStatusMap);
export const getReportStatus = createLookup(reportStatusMap);
export const getReportType = createLookup(reportTypeMap);

/** Opções (value/label) para selects de filtro. */
function toOptions(map: Record<string, StatusMeta>) {
  return Object.entries(map).map(([value, meta]) => ({ value, label: meta.label }));
}

export const jobStatusOptions = toOptions(jobStatusMap);
export const applicationStatusOptions = toOptions(applicationStatusMap);
export const accountStatusOptions = toOptions(accountStatusMap);
export const transactionStatusOptions = toOptions(transactionStatusMap);
export const reportStatusOptions = toOptions(reportStatusMap);

export const BADGE_BASE = 'inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-full';
