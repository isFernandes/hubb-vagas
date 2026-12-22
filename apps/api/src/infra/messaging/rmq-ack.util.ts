import { RmqContext } from '@nestjs/microservices';

export function ackMessage(context?: RmqContext): void {
  try {
    if (
      context &&
      typeof context.getChannelRef === 'function' &&
      typeof context.getMessage === 'function'
    ) {
      const channel = context.getChannelRef();
      const message = context.getMessage();
      if (channel && message && typeof channel.ack === 'function') {
        channel.ack(message);
      }
    }
  } catch {
    // Ignore ack failures when channel is already closed or mocked
  }
}

export function nackMessage(context?: RmqContext, requeue = false): void {
  try {
    if (
      context &&
      typeof context.getChannelRef === 'function' &&
      typeof context.getMessage === 'function'
    ) {
      const channel = context.getChannelRef();
      const message = context.getMessage();
      if (channel && message && typeof channel.nack === 'function') {
        channel.nack(message, false, requeue);
      }
    }
  } catch {
    // Ignore nack failures when channel is already closed or mocked
  }
}
