import { describe, it, expect } from 'vitest';
import { Test } from '@nestjs/testing';
import { TracerService } from '@nestjs/observe';
import { ObserveModule, ObserveInstrument } from './observe';

describe('NestJS Observe integration', () => {
  it('exports ObserveModule and ObserveInstrument', () => {
    expect(ObserveModule).toBeDefined();
    expect(ObserveInstrument).toBeDefined();
  });

  it('compiles with enabled: false and resolves TracerService', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ObserveModule.forRoot({
          enabled: false,
          serviceId: 'hubb-vagas-api-test',
          shutdownFlushTimeout: 0,
        }),
      ],
    }).compile();

    const tracer = moduleRef.get(TracerService);
    expect(tracer).toBeDefined();
    await moduleRef.close();
  }, 15000);
});
