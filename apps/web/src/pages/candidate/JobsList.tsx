import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Link } from 'react-router-dom';
import { Search, MapPin, Briefcase, Navigation, X } from 'lucide-react';
import { toast } from 'sonner';
import { QueryErrorState } from '@/components/QueryErrorState';
import { CardGridSkeleton } from '@/components/Skeletons';
import { formatCurrency } from '@/lib/formatters';

interface CandidateJob {
  id: string;
  title: string;
  description: string;
  location: string;
  contractType: string;
  paymentAmountCents: number;
}

export default function JobsList() {
  const { user } = useAuth();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [locationInput, setLocationInput] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [contractType, setContractType] = useState('');
  const [radius, setRadius] = useState<number>(0);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [isLocating, setIsLocating] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const timer = setTimeout(() => setLocationFilter(locationInput), 300);
    return () => clearTimeout(timer);
  }, [locationInput]);

  const { data: jobs, isLoading, isError, refetch } = useQuery<CandidateJob[]>({
    queryKey: ['candidate-jobs', search, locationFilter, contractType, radius, latitude, longitude],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      if (locationFilter) params.append('location', locationFilter);
      if (contractType) params.append('contractType', contractType);
      if (radius > 0 && latitude !== null && longitude !== null) {
        params.append('radius', radius.toString());
        params.append('latitude', latitude.toString());
        params.append('longitude', longitude.toString());
      }
      const { data } = await api.get(`/jobs?${params.toString()}`);
      return data;
    },
  });

  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocalização não é suportada pelo seu navegador.');
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude);
        setLongitude(position.coords.longitude);
        if (radius === 0) setRadius(10);
        setIsLocating(false);
        toast.success('Localização obtida com sucesso!');
      },
      () => {
        toast.error('Não foi possível obter sua localização.');
        setIsLocating(false);
      },
    );
  };

  const clearLocation = () => {
    setLatitude(null);
    setLongitude(null);
    setRadius(0);
  };

  return (
    <div className="min-h-screen bg-slate-950 p-6 text-slate-100 md:p-12">
      <header className="mb-10 flex flex-col items-start justify-between gap-4 border-b border-slate-800 pb-6 md:flex-row md:items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Vagas Disponíveis</h1>
          <p className="mt-1 text-slate-400">Encontre seu próximo desafio, {user?.email}</p>
        </div>
      </header>

      <div className="mb-8 max-w-3xl space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="relative md:col-span-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <Input
              type="text"
              aria-label="Buscar vagas por título"
              placeholder="Buscar por título..."
              className="border-slate-700 bg-slate-900/80 pl-9 text-white focus-visible:ring-indigo-500"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>
          <Input
            type="text"
            aria-label="Filtrar por cidade ou local"
            placeholder="Filtrar por cidade/local..."
            className="border-slate-700 bg-slate-900/80 text-white focus-visible:ring-indigo-500"
            value={locationInput}
            onChange={(e) => setLocationInput(e.target.value)}
          />
          <select
            aria-label="Tipo de contrato"
            value={contractType}
            onChange={(e) => setContractType(e.target.value)}
            className="rounded-md border border-slate-700 bg-slate-900/80 p-2 text-sm text-white"
          >
            <option value="">Todos os contratos</option>
            <option value="Diária">Diária</option>
            <option value="Fim de Semana">Fim de Semana</option>
            <option value="Freelance">Freelance</option>
            <option value="Temporário">Temporário</option>
          </select>
        </div>

        <div className="flex flex-col items-start gap-4 rounded-lg border border-slate-800 bg-slate-900/50 p-4 md:flex-row md:items-center">
          <Button
            variant="outline"
            className="w-full border-indigo-500/30 bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20 hover:text-indigo-300 md:w-auto"
            onClick={handleGetLocation}
            disabled={isLocating}
          >
            <Navigation className={`mr-2 h-4 w-4 ${isLocating ? 'animate-spin' : ''}`} />
            {isLocating ? 'Localizando...' : latitude !== null ? 'Localização Ativa' : 'Buscar Próximas a Mim'}
          </Button>

          {latitude !== null && longitude !== null && (
            <div className="flex w-full flex-1 items-center gap-3">
              <span className="whitespace-nowrap text-sm text-slate-400">Raio: {radius}km</span>
              <input
                type="range"
                aria-label="Raio de busca em quilômetros"
                min="1"
                max="50"
                value={radius}
                onChange={(e) => setRadius(parseInt(e.target.value, 10))}
                className="flex-1 accent-indigo-500"
              />
              <Button variant="ghost" size="sm" onClick={clearLocation} className="text-slate-400 hover:text-white">
                <X className="mr-1 h-4 w-4" /> Limpar
              </Button>
            </div>
          )}
        </div>
      </div>

      {isLoading ? (
        <CardGridSkeleton count={6} />
      ) : isError ? (
        <QueryErrorState
          title="Erro ao carregar vagas"
          onRetry={() => refetch()}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {!jobs || jobs.length === 0 ? (
            <div className="col-span-full py-20 text-center">
              <h3 className="mb-2 text-xl font-medium text-slate-300">Nenhuma vaga encontrada</h3>
              <p className="text-slate-500">Tente ajustar sua busca.</p>
            </div>
          ) : (
            jobs.map((job) => (
              <Card key={job.id} className="border-slate-800 bg-slate-900 transition-colors hover:border-indigo-500/50">
                <CardHeader>
                  <CardTitle className="text-xl text-white">{job.title}</CardTitle>
                  <CardDescription className="line-clamp-2 text-slate-400">{job.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap gap-2 text-sm text-slate-300">
                    <span className="flex items-center rounded bg-slate-800 px-2 py-1"><MapPin className="mr-1 h-3 w-3" /> {job.location}</span>
                    <span className="flex items-center rounded bg-slate-800 px-2 py-1"><Briefcase className="mr-1 h-3 w-3" /> {job.contractType}</span>
                    {job.paymentAmountCents > 0 && (
                      <span className="flex items-center rounded bg-slate-800 px-2 py-1 font-bold text-emerald-400">
                        {formatCurrency(job.paymentAmountCents)}
                      </span>
                    )}
                  </div>
                  <Link to={`/jobs/${job.id}`} className="block">
                    <Button className="w-full bg-indigo-600 text-white shadow-[0_0_15px_rgba(79,70,229,0.2)] hover:bg-indigo-700">
                      Ver Detalhes
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
}
