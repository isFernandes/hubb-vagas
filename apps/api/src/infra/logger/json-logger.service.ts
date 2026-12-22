import { ConsoleLogger, Injectable } from '@nestjs/common';

@Injectable()
export class JsonLoggerService extends ConsoleLogger {
  protected printMessages(
    messages: unknown[],
    context?: string,
    logLevel?: string,
    writeStreamType?: 'stdout' | 'stderr',
  ) {
    messages.forEach((message) => {
      let formattedMessage: unknown;
      if (message instanceof Error) {
        formattedMessage = {
          text: message.message,
          name: message.name,
          stack: message.stack,
        };
      } else if (typeof message === 'object' && message !== null) {
        formattedMessage = message;
      } else {
        formattedMessage = { text: message };
      }

      const logObj = {
        timestamp: new Date().toISOString(),
        level: logLevel,
        context: context || this.context,
        message: formattedMessage,
      };

      let output: string;
      try {
        output = JSON.stringify(logObj) + '\n';
      } catch {
        output =
          JSON.stringify({
            timestamp: logObj.timestamp,
            level: logLevel,
            context: context || this.context,
            message: { text: String(message) },
          }) + '\n';
      }

      if (writeStreamType === 'stderr') {
        process.stderr.write(output);
      } else {
        process.stdout.write(output);
      }
    });
  }
}
