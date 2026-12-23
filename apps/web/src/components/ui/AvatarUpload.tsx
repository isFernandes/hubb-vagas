import React, { useEffect, useRef, useState } from 'react';
import { User } from 'lucide-react';

interface Props {
  defaultImage?: string | null;
  onImageCompressed: (base64: string) => void;
}

export function AvatarUpload({ defaultImage, onImageCompressed }: Props) {
  const [preview, setPreview] = useState<string | null>(defaultImage || null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPreview(defaultImage || null);
  }, [defaultImage]);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const size = 256;
        canvas.width = size;
        canvas.height = size;

        if (ctx) {
          // Center-crop to square 1:1 before scaling
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          const dataUri = canvas.toDataURL('image/jpeg', 0.8);
          setPreview(dataUri);
          onImageCompressed(dataUri);
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <button
        type="button"
        aria-label="Alterar foto de perfil"
        className="w-28 h-28 rounded-full overflow-hidden bg-slate-800/60 flex items-center justify-center border-2 border-dashed border-slate-500 cursor-pointer hover:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors"
        onClick={() => inputRef.current?.click()}
      >
        {preview ? (
          <img src={preview} alt="Avatar" className="w-full h-full object-cover" />
        ) : (
          <User className="w-10 h-10 text-slate-400" />
        )}
      </button>
      <input
        type="file"
        accept="image/*"
        className="hidden"
        ref={inputRef}
        onChange={handleFile}
      />
      <span className="text-sm text-slate-400">Clique para enviar foto</span>
    </div>
  );
}
