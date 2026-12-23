import { NestFactory, HttpAdapterHost } from '@nestjs/core';
import { AppModule } from './app.module';
import { ObserveInstrument } from './observe';
import { Transport, MicroserviceOptions } from '@nestjs/microservices';
import { ConfigService } from '@nestjs/config';
import { JsonLoggerService } from './infra/logger/json-logger.service';
import { LoggingInterceptor } from './infra/logger/logging.interceptor';
import { ZodValidationPipe } from 'nestjs-zod';
import { PrismaClientExceptionFilter } from './infra/filters/prisma-client-exception.filter';
import { json, urlencoded } from 'express';
import helmet from 'helmet';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    instrument: ObserveInstrument,
  });
  app.use(helmet());
  app.use(json({ limit: '1mb' }));
  app.use(urlencoded({ extended: true, limit: '1mb' }));
  app.enableCors({
    origin: process.env.FRONTEND_URL
      ? process.env.FRONTEND_URL.split(',').map((o) => o.trim())
      : process.env.NODE_ENV === 'production'
        ? false
        : ['http://localhost:5173'],
    credentials: true,
  });
  app.enableShutdownHooks();
  app.useLogger(new JsonLoggerService());
  app.useGlobalInterceptors(new LoggingInterceptor());
  app.useGlobalPipes(new ZodValidationPipe());

  const { httpAdapter } = app.get(HttpAdapterHost);
  app.useGlobalFilters(new PrismaClientExceptionFilter(httpAdapter));

  const configService = app.get(ConfigService);

  const rabbitmqUrl =
    configService.get<string>('RABBITMQ_URL') ||
    'amqp://guest:guest@localhost:5672';

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.RMQ,
    options: {
      urls: [rabbitmqUrl],
      queue: 'accounts_queue',
      noAck: false,
      prefetchCount: 10,
      queueOptions: {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': '',
          'x-dead-letter-routing-key': 'accounts_queue_dlq',
        },
      },
    },
  });

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.RMQ,
    options: {
      urls: [rabbitmqUrl],
      queue: 'hubb_events_queue',
      noAck: false,
      prefetchCount: 10,
      queueOptions: {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': '',
          'x-dead-letter-routing-key': 'hubb_events_queue_dlq',
        },
      },
    },
  });

  await app.startAllMicroservices();

  const port = configService.get<string>('PORT') || '3000';
  await app.listen(port).then(() => {
    console.log(`Server running on port ${port} 🚀🚀🚀`);
  });
}
bootstrap();
