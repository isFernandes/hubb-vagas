import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthService } from './auth.service';
import { UnauthorizedException, ForbiddenException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';

vi.mock('bcrypt', () => ({
  compare: vi.fn(),
  hashSync: vi.fn(),
}));

describe('AuthService', () => {
  let service: AuthService;
  let prisma: any;
  let jwtService: any;
  let redis: any;

  beforeEach(() => {
    prisma = {
      account: {
        findUnique: vi.fn(),
      },
    };
    jwtService = {
      sign: vi.fn().mockReturnValue('mock_jwt_token'),
    };
    redis = {
      get: vi.fn(),
      setex: vi.fn().mockResolvedValue('OK'),
      del: vi.fn().mockResolvedValue(1),
      scan: vi.fn().mockResolvedValue(['0', []]),
    };

    service = new AuthService(prisma, jwtService, redis);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('login', () => {
    it('should throw UnauthorizedException if account not found', async () => {
      prisma.account.findUnique.mockResolvedValue(null);

      await expect(
        service.login({ email: 'test@example.com', password: 'password123' }),
      ).rejects.toThrow(UnauthorizedException);

      expect(redis.setex).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedException if password does not match', async () => {
      prisma.account.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'test@example.com',
        password: 'hashedpassword',
        role: 'USER',
        user: { id: 'profile-1' },
      });
      (bcrypt.compare as any).mockResolvedValue(false);

      await expect(
        service.login({ email: 'test@example.com', password: 'wrongpassword' }),
      ).rejects.toThrow(UnauthorizedException);

      expect(redis.setex).not.toHaveBeenCalled();
    });

    it('should save session to Redis with 86400 TTL and return access token with jti', async () => {
      const mockAccount = {
        id: 'user-123',
        email: 'test@example.com',
        password: 'hashedpassword',
        role: 'USER',
        user: { id: 'user-profile-123' },
      };
      prisma.account.findUnique.mockResolvedValue(mockAccount);
      (bcrypt.compare as any).mockResolvedValue(true);

      const result = await service.login(
        { email: 'test@example.com', password: 'password123' },
        { ip: '192.168.1.1', userAgent: 'Mozilla/5.0' },
      );

      expect(result.access_token).toBe('mock_jwt_token');
      expect(result.jti).toBeDefined();
      expect(typeof result.jti).toBe('string');
      expect(result.user).toEqual({
        id: 'user-123',
        email: 'test@example.com',
        role: 'USER',
        profileId: 'user-profile-123',
      });

      expect(jwtService.sign).toHaveBeenCalledTimes(1);
      const signPayload = jwtService.sign.mock.calls[0][0];
      expect(signPayload.sub).toBe('user-123');
      expect(signPayload.email).toBe('test@example.com');
      expect(signPayload.role).toBe('USER');
      expect(signPayload.jti).toBeDefined();
      expect(typeof signPayload.jti).toBe('string');

      expect(redis.setex).toHaveBeenCalledTimes(1);
      const [key, ttl, valueStr] = redis.setex.mock.calls[0];
      expect(key).toBe(`user:sessions:user-123:${signPayload.jti}`);
      expect(ttl).toBe(86400);

      const sessionData = JSON.parse(valueStr);
      expect(sessionData.ip).toBe('192.168.1.1');
      expect(sessionData.userAgent).toBe('Mozilla/5.0');
      expect(sessionData.createdAt).toBeDefined();
    });

    it('should throw ForbiddenException if account is SUSPENDED or BANNED', async () => {
      prisma.account.findUnique.mockResolvedValue({
        id: 'user-banned',
        email: 'banned@example.com',
        password: 'hashedpassword',
        role: 'USER',
        status: 'BANNED',
        user: { id: 'profile-1' },
      });
      (bcrypt.compare as any).mockResolvedValue(true);

      await expect(
        service.login({
          email: 'banned@example.com',
          password: 'password123',
        }),
      ).rejects.toThrow(ForbiddenException);

      expect(redis.setex).not.toHaveBeenCalled();
    });

    it('should resolve profileId for ADMIN accounts', async () => {
      prisma.account.findUnique.mockResolvedValue({
        id: 'admin-1',
        email: 'admin@example.com',
        password: 'hashedpassword',
        role: 'ADMIN',
        status: 'ACTIVE',
        adminProfile: { id: 'admin-profile-1' },
      });
      (bcrypt.compare as any).mockResolvedValue(true);

      const result = await service.login({
        email: 'admin@example.com',
        password: 'password123',
      });

      expect(result.user.profileId).toBe('admin-profile-1');
    });

    it('should delete Redis session key on logout', async () => {
      await service.logout('user-123', 'jti-abc');
      expect(redis.del).toHaveBeenCalledWith('user:sessions:user-123:jti-abc');
    });

    it('should fallback to default client info if ip/userAgent not provided', async () => {
      const mockAccount = {
        id: 'user-456',
        email: 'company@example.com',
        password: 'hashedpassword',
        role: 'COMPANY',
        company: { id: 'company-profile-456' },
      };
      prisma.account.findUnique.mockResolvedValue(mockAccount);
      (bcrypt.compare as any).mockResolvedValue(true);

      const result = await service.login({
        email: 'company@example.com',
        password: 'password123',
      });

      expect(result.user.profileId).toBe('company-profile-456');
      expect(redis.setex).toHaveBeenCalledTimes(1);
      const [key, ttl, valueStr] = redis.setex.mock.calls[0];
      expect(ttl).toBe(86400);
      const sessionData = JSON.parse(valueStr);
      expect(sessionData.ip).toBe('unknown');
      expect(sessionData.userAgent).toBe('unknown');
    });
  });
});
