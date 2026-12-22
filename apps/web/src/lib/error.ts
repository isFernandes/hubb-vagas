export function getApiErrorMessage(err: unknown, fallback: string): string {
  const anyErr = err as { response?: { data?: { message?: string | string[] } } };
  const message = anyErr?.response?.data?.message;
  if (Array.isArray(message)) {
    return message.join(' • ');
  }
  if (typeof message === 'string' && message.trim().length > 0) {
    return message;
  }
  return fallback;
}
