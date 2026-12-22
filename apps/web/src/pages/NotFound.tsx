import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 text-center">
      <h1 className="text-7xl font-extrabold text-indigo-500 mb-4">404</h1>
      <h2 className="text-2xl font-bold text-white mb-2">Página não encontrada</h2>
      <p className="text-slate-400 mb-8 max-w-md">
        O endereço que você tentou acessar não existe ou foi movido.
      </p>
      <Link to="/">
        <Button className="bg-indigo-600 hover:bg-indigo-700 text-white">
          Voltar ao Início
        </Button>
      </Link>
    </div>
  );
}
