import { cn } from '@/lib/utils';

function Block({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-slate-800', className)} />;
}

interface CardGridSkeletonProps {
  count?: number;
  className?: string;
}

export function CardGridSkeleton({ count = 6, className }: CardGridSkeletonProps) {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className={cn('grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3', className)}
    >
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-5">
          <Block className="h-5 w-3/4" />
          <Block className="h-4 w-1/2" />
          <Block className="h-4 w-full" />
          <Block className="h-8 w-1/3" />
        </div>
      ))}
    </div>
  );
}

interface TableSkeletonProps {
  rows?: number;
  columns?: number;
  className?: string;
}

export function TableSkeleton({ rows = 5, columns = 5, className }: TableSkeletonProps) {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className={cn('space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-4', className)}
    >
      <div className="flex gap-4">
        {Array.from({ length: columns }).map((_, i) => (
          <Block key={i} className="h-4 flex-1 bg-slate-700/60" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-4">
          {Array.from({ length: columns }).map((_, c) => (
            <Block key={c} className="h-6 flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function DetailSkeleton({ className }: { className?: string }) {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className={cn('space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6', className)}
    >
      <Block className="h-8 w-2/3" />
      <Block className="h-4 w-1/3" />
      <div className="space-y-2 pt-2">
        <Block className="h-4 w-full" />
        <Block className="h-4 w-full" />
        <Block className="h-4 w-5/6" />
      </div>
      <Block className="h-24 w-full" />
    </div>
  );
}
