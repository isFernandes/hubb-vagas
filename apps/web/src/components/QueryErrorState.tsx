import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface Props {
  title?: string;
  message?: string;
  onRetry: () => void;
  className?: string;
}

export function QueryErrorState({
  title = 'Não foi possível carregar os dados',
  message = 'Ocorreu um erro ao buscar as informações. Verifique sua conexão e tente novamente.',
  onRetry,
  className,
}: Props) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center text-center gap-3 rounded-xl border border-slate-800 bg-slate-900 p-8',
        className,
      )}
    >
      <AlertTriangle className="h-8 w-8 text-red-400" aria-hidden="true" />
      <h2 className="text-lg font-semibold text-slate-100">{title}</h2>
      <p className="text-sm text-slate-400 max-w-md">{message}</p>
      <Button
        type="button"
        onClick={onRetry}
        className="bg-indigo-600 hover:bg-indigo-500 text-white"
      >
        Tentar novamente
      </Button>
    </div>
  );
}
