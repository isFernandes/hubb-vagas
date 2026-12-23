import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/error';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Star } from 'lucide-react';
import { toast } from 'sonner';

interface ReviewModalProps {
  applicationId: string;
  onClose: () => void;
}

export function ReviewModal({ applicationId, onClose }: ReviewModalProps) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const queryClient = useQueryClient();

  const reviewMutation = useMutation({
    mutationFn: async () => {
      await api.post(`/reviews/application/${applicationId}`, { rating, comment });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['job-details'] });
      queryClient.invalidateQueries({ queryKey: ['my-applications'] });
      toast.success('Avaliação enviada com sucesso!');
      onClose();
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Erro ao enviar avaliação.'));
    },
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl">Avaliar Experiência</DialogTitle>
        </DialogHeader>

        <div className="space-y-5">
          <div className="flex justify-center gap-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                aria-label={`Nota ${star}`}
                onClick={() => setRating(star)}
                className={`p-1 transition-colors ${rating >= star ? 'text-yellow-400' : 'text-slate-600 hover:text-slate-400'}`}
              >
                <Star className="h-8 w-8 fill-current" />
              </button>
            ))}
          </div>

          <div>
            <Label htmlFor="review-comment" className="mb-1 block text-slate-300">Comentário (opcional)</Label>
            <textarea
              id="review-comment"
              className="min-h-[100px] w-full rounded-lg border border-slate-800 bg-slate-950 p-3 text-slate-200 focus:border-indigo-500 focus:outline-none"
              placeholder="Conte como foi sua experiência... (opcional)"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={onClose} disabled={reviewMutation.isPending} className="text-slate-400 hover:text-white">
              Cancelar
            </Button>
            <Button
              onClick={() => reviewMutation.mutate()}
              disabled={reviewMutation.isPending || rating === 0}
              className="bg-indigo-600 text-white hover:bg-indigo-700"
            >
              {reviewMutation.isPending ? 'Enviando...' : 'Enviar Avaliação'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
