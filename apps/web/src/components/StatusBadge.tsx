import { BADGE_BASE, type StatusMeta } from '@/lib/status';
import { cn } from '@/lib/utils';

interface Props {
  meta: StatusMeta;
  className?: string;
}

export function StatusBadge({ meta, className }: Props) {
  return <span className={cn(BADGE_BASE, meta.badge, className)}>{meta.label}</span>;
}
