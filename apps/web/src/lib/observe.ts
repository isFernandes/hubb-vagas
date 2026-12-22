import { observe } from '@nestjs/observe-browser';
import {
  clickSpans,
  errorData,
  failedRequests,
  longFrames,
} from '@nestjs/observe-browser/addons';

export function initBrowserObserve(): void {
  const publicKey = import.meta.env.VITE_OBSERVE_PUBLIC_KEY;
  if (!publicKey || import.meta.env.MODE === 'test') {
    return;
  }

  observe.init({
    publicKey,
    enabled: true,
    environment: import.meta.env.MODE,
    release: import.meta.env.VITE_APP_RELEASE || 'local',
    tracePropagationTargets: [
      import.meta.env.VITE_API_URL || 'http://localhost:3000',
    ],
    attribution: true,
    integrations: [failedRequests(), clickSpans(), longFrames(), errorData()],
    beforeSend(event) {
      if (
        event.type === 'error' &&
        event.error.message.includes('ResizeObserver')
      ) {
        return null;
      }
      return event;
    },
  });
}

export { observe };
