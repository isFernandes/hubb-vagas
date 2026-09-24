import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SessionsController } from './sessions.controller';
import { UnauthorizedException } from '@nestjs/common';

describe('SessionsController', () => {
  let controller: SessionsController;
  let redis: any;

  beforeEach(() => {
    redis = {
      scan: vi.fn(),
      keys: vi.fn(),
      get: vi.fn(),
      del: vi.fn(),
    };

    controller = new SessionsController(redis);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getSessions', () => {
    it('should throw UnauthorizedException if user is not in request', async () => {
      await expect(controller.getSessions({ user: null })).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should return empty list if no keys match pattern', async () => {
      redis.scan.mockResolvedValue(['0', []]);

      const req = { user: { id: 'user-1', jti: 'current-jti' } };
      const result = await controller.getSessions(req);

      expect(result).toEqual([]);
      expect(redis.scan).toHaveBeenCalledWith(
        '0',
        'MATCH',
        'user:sessions:user-1:*',
        'COUNT',
        100,
      );
    });

    it('should scan matching session keys, parse metadata, and identify current session', async () => {
      const now = new Date();
      const earlier = new Date(now.getTime() - 60000);

      redis.scan.mockResolvedValue([
        '0',
        ['user:sessions:user-1:jti-old', 'user:sessions:user-1:jti-current'],
      ]);

      redis.get.mockImplementation(async (key: string) => {
        if (key === 'user:sessions:user-1:jti-old') {
          return JSON.stringify({
            ip: '192.168.0.1',
            userAgent: 'Chrome on Windows',
            createdAt: earlier.toISOString(),
          });
        }
        if (key === 'user:sessions:user-1:jti-current') {
          return JSON.stringify({
            ip: '10.0.0.1',
            userAgent: 'Firefox on Mac',
            createdAt: now.toISOString(),
          });
        }
        return null;
      });

      const req = { user: { id: 'user-1', jti: 'jti-current' } };
      const result = await controller.getSessions(req);

      expect(result).toHaveLength(2);
      // Newest should be first (sorted by createdAt desc)
      expect(result[0]).toEqual({
        jti: 'jti-current',
        ip: '10.0.0.1',
        userAgent: 'Firefox on Mac',
        createdAt: now.toISOString(),
        isCurrent: true,
      });
      expect(result[1]).toEqual({
        jti: 'jti-old',
        ip: '192.168.0.1',
        userAgent: 'Chrome on Windows',
        createdAt: earlier.toISOString(),
        isCurrent: false,
      });
    });

    it('should extract current jti from Authorization header if req.user.jti is missing', async () => {
      redis.scan.mockResolvedValue(['0', ['user:sessions:user-1:jti-from-header']]);
      redis.get.mockResolvedValue(
        JSON.stringify({
          ip: '127.0.0.1',
          userAgent: 'Postman',
          createdAt: new Date().toISOString(),
        }),
      );

      const tokenPayload = Buffer.from(
        JSON.stringify({ sub: 'user-1', jti: 'jti-from-header' }),
      ).toString('base64url');
      const req = {
        user: { sub: 'user-1' },
        headers: {
          authorization: `Bearer header.${tokenPayload}.signature`,
        },
      };

      const result = await controller.getSessions(req);
      expect(result).toHaveLength(1);
      expect(result[0].jti).toBe('jti-from-header');
      expect(result[0].isCurrent).toBe(true);
    });

    it('should handle multi-batch scan iteration until cursor is 0', async () => {
      redis.scan
        .mockResolvedValueOnce(['42', ['user:sessions:user-1:jti-batch1']])
        .mockResolvedValueOnce(['0', ['user:sessions:user-1:jti-batch2']]);

      redis.get.mockImplementation(async (key: string) => {
        return JSON.stringify({
          ip: '127.0.0.1',
          userAgent: 'Agent',
          createdAt: new Date().toISOString(),
        });
      });

      const req = { user: { id: 'user-1' } };
      const result = await controller.getSessions(req);

      expect(result).toHaveLength(2);
      expect(redis.scan).toHaveBeenCalledTimes(2);
      expect(redis.scan).toHaveBeenNthCalledWith(
        1,
        '0',
        'MATCH',
        'user:sessions:user-1:*',
        'COUNT',
        100,
      );
      expect(redis.scan).toHaveBeenNthCalledWith(
        2,
        '42',
        'MATCH',
        'user:sessions:user-1:*',
        'COUNT',
        100,
      );
    });

    it('should fallback to redis.keys if scan is not available', async () => {
      redis.scan = undefined;
      redis.keys.mockResolvedValue(['user:sessions:user-2:jti-fallback']);
      redis.get.mockResolvedValue(
        JSON.stringify({
          ip: '1.2.3.4',
          userAgent: 'FallbackBrowser',
          createdAt: new Date().toISOString(),
        }),
      );

      const req = { user: { id: 'user-2' } };
      const result = await controller.getSessions(req);

      expect(result).toHaveLength(1);
      expect(result[0].jti).toBe('jti-fallback');
      expect(redis.keys).toHaveBeenCalledWith('user:sessions:user-2:*');
    });

    it('should ignore keys with corrupted or null session data', async () => {
      redis.scan.mockResolvedValue([
        '0',
        ['user:sessions:user-1:corrupted', 'user:sessions:user-1:expired', 'user:sessions:user-1:valid'],
      ]);

      redis.get.mockImplementation(async (key: string) => {
        if (key.includes('corrupted')) return 'NOT_JSON';
        if (key.includes('expired')) return null;
        return JSON.stringify({
          ip: '1.1.1.1',
          userAgent: 'ValidBrowser',
          createdAt: new Date().toISOString(),
        });
      });

      const req = { user: { id: 'user-1' } };
      const result = await controller.getSessions(req);

      expect(result).toHaveLength(1);
      expect(result[0].jti).toBe('valid');
    });
  });

  describe('revokeSession', () => {
    it('should throw UnauthorizedException if req.user is missing', async () => {
      await expect(
        controller.revokeSession('target-jti', { user: null }),
      ).rejects.toThrow(UnauthorizedException);
      expect(redis.del).not.toHaveBeenCalled();
    });

    it('should delete target key user:sessions:{userId}:{jti} from Redis', async () => {
      redis.del.mockResolvedValue(1);

      const req = { user: { id: 'user-123' } };
      const response = await controller.revokeSession('session-abc', req);

      expect(redis.del).toHaveBeenCalledWith('user:sessions:user-123:session-abc');
      expect(response).toEqual({ message: 'Sessão revogada com sucesso.' });
    });

    it('should sanitize jti if full key prefix is supplied', async () => {
      redis.del.mockResolvedValue(1);

      const req = { user: { sub: 'user-123' } };
      const response = await controller.revokeSession('user:sessions:user-123:clean-jti', req);

      expect(redis.del).toHaveBeenCalledWith('user:sessions:user-123:clean-jti');
      expect(response).toEqual({ message: 'Sessão revogada com sucesso.' });
    });
  });
});
