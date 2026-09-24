import { describe, it, expect, vi, beforeEach } from 'vitest';
import { JwtAuthGuard } from './jwt-auth.guard';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;
  let redis: any;

  beforeEach(() => {
    redis = {
      get: vi.fn(),
    };
    guard = new JwtAuthGuard(redis);
  });

  it('should be defined', () => {
    expect(guard).toBeDefined();
  });

  const createMockExecutionContext = (authHeader?: string, user?: any): ExecutionContext => {
    const request = {
      headers: {
        authorization: authHeader,
      },
      user,
    };
    return {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => ({}),
      }),
      getClass: vi.fn(),
      getHandler: vi.fn(),
    } as unknown as ExecutionContext;
  };

  it('should return false if super.canActivate returns false', async () => {
    vi.spyOn(AuthGuard('jwt').prototype, 'canActivate').mockResolvedValue(false as any);
    const context = createMockExecutionContext();

    const result = await guard.canActivate(context);
    expect(result).toBe(false);
    expect(redis.get).not.toHaveBeenCalled();
  });

  it('should throw UnauthorizedException if jti or sub cannot be resolved from token payload', async () => {
    vi.spyOn(AuthGuard('jwt').prototype, 'canActivate').mockResolvedValue(true as any);
    // Invalid bearer payload without jti
    const tokenWithoutJti = `header.${Buffer.from(JSON.stringify({ sub: 'user-1' })).toString('base64url')}.sig`;
    const context = createMockExecutionContext(`Bearer ${tokenWithoutJti}`);

    await expect(guard.canActivate(context)).rejects.toThrow(
      new UnauthorizedException('Sessão revogada ou expirada.'),
    );
  });

  it('should throw UnauthorizedException if session does not exist in Redis', async () => {
    vi.spyOn(AuthGuard('jwt').prototype, 'canActivate').mockResolvedValue(true as any);
    const token = `header.${Buffer.from(JSON.stringify({ sub: 'user-123', jti: 'session-abc' })).toString('base64url')}.sig`;
    const context = createMockExecutionContext(`Bearer ${token}`);

    redis.get.mockResolvedValue(null);

    await expect(guard.canActivate(context)).rejects.toThrow(
      new UnauthorizedException('Sessão revogada ou expirada.'),
    );
    expect(redis.get).toHaveBeenCalledWith('user:sessions:user-123:session-abc');
  });

  it('should return true if session exists in Redis for the given token', async () => {
    vi.spyOn(AuthGuard('jwt').prototype, 'canActivate').mockResolvedValue(true as any);
    const token = `header.${Buffer.from(JSON.stringify({ sub: 'user-123', jti: 'session-abc' })).toString('base64url')}.sig`;
    const context = createMockExecutionContext(`Bearer ${token}`);

    redis.get.mockResolvedValue(JSON.stringify({ ip: '127.0.0.1', userAgent: 'test-agent' }));

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
    expect(redis.get).toHaveBeenCalledWith('user:sessions:user-123:session-abc');
  });

  it('should also verify session if payload is provided via request.user', async () => {
    vi.spyOn(AuthGuard('jwt').prototype, 'canActivate').mockResolvedValue(true as any);
    const context = createMockExecutionContext(undefined, { sub: 'user-456', jti: 'session-xyz' });

    redis.get.mockResolvedValue(JSON.stringify({ ip: '127.0.0.1' }));

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
    expect(redis.get).toHaveBeenCalledWith('user:sessions:user-456:session-xyz');
  });
});
