import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ObserveErrorBoundary,
  observeRootErrorHandlers,
} from '@nestjs/observe-browser/react';
import { initBrowserObserve } from './lib/observe';
import './index.css';
import App from './App.tsx';

initBrowserObserve();

createRoot(document.getElementById('root')!, observeRootErrorHandlers()).render(
  <StrictMode>
    <ObserveErrorBoundary
      fallback={
        <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6">
          Ocorreu um erro inesperado. Recarregue a página.
        </div>
      }
    >
      <App />
    </ObserveErrorBoundary>
  </StrictMode>,
);
