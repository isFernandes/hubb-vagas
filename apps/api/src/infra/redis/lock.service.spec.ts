import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LockService } from './lock.service';

describe('LockService', () => {
  let service: LockService;
  let redis: any;

  beforeEach(() => {
    redis = {
      set: vi.fn(),
      del: vi.fn(),
      eval: vi.fn().mockResolvedValue(1),
    };
    service = new LockService(redis);
  });

  it('should return a unique token when lock is acquired', async () => {
    redis.set.mockResolvedValue('OK');
    const token = await service.acquireLock('job-lock:1', 30);
    expect(typeof token).toBe('string');
    expect(redis.set).toHaveBeenCalledWith('job-lock:1', token, 'EX', 30, 'NX');
  });

  it('should return null when lock is already held', async () => {
    redis.set.mockResolvedValue(null);
    const token = await service.acquireLock('job-lock:1', 30);
    expect(token).toBeNull();
  });

  it('should release lock atomically via Lua when token is provided', async () => {
    await service.releaseLock('job-lock:1', 'my-token');
    expect(redis.eval).toHaveBeenCalledWith(
      expect.stringContaining('redis.call("del", KEYS[1])'),
      1,
      'job-lock:1',
      'my-token',
    );
  });
});
