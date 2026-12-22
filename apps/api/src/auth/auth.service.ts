import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  Inject,
} from '@nestjs/common';
import { PrismaService } from '../infra/prisma/prisma.service';
import { AuthDto } from './dto/auth.dto';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { Redis } from 'ioredis';
import { randomUUID } from 'crypto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
  ) {}

  async login(
    authDto: AuthDto,
    clientInfoOrIp?: { ip?: string; userAgent?: string } | string,
    userAgentParam?: string,
  ) {
    const { email, password } = authDto;

    const user = await this.prisma.account.findUnique({
      where: { email },
      include: {
        user: true,
        company: true,
        adminProfile: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.status && user.status !== 'ACTIVE') {
      throw new ForbiddenException('Conta suspensa ou banida.');
    }

    const profileId =
      user.role === 'COMPANY'
        ? user.company?.id
        : user.role === 'ADMIN'
          ? user.adminProfile?.id
          : user.user?.id;
    const jti = randomUUID();
    const payload = { sub: user.id, email: user.email, role: user.role, jti };

    const ip =
      typeof clientInfoOrIp === 'string'
        ? clientInfoOrIp
        : clientInfoOrIp?.ip || 'unknown';
    const userAgent =
      typeof clientInfoOrIp === 'string'
        ? userAgentParam || 'unknown'
        : clientInfoOrIp?.userAgent || 'unknown';

    await this.redis.setex(
      `user:sessions:${user.id}:${jti}`,
      86400,
      JSON.stringify({ ip, userAgent, createdAt: new Date() }),
    );

    return {
      access_token: this.jwtService.sign(payload),
      jti,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        profileId: profileId,
      },
    };
  }

  async logout(userId: string, jti?: string) {
    if (jti) {
      await this.redis.del(`user:sessions:${userId}:${jti}`);
    }
    return { message: 'Logout realizado com sucesso.' };
  }

  async revokeAllUserSessions(userId: string, exceptJti?: string) {
    const pattern = `user:sessions:${userId}:*`;
    let keys: string[] = [];

    if (typeof this.redis.scan === 'function') {
      let cursor = '0';
      do {
        const [nextCursor, matchedKeys] = await this.redis.scan(
          cursor,
          'MATCH',
          pattern,
          'COUNT',
          100,
        );
        cursor = nextCursor;
        if (matchedKeys && matchedKeys.length > 0) {
          keys.push(...matchedKeys);
        }
      } while (cursor !== '0');
      keys = Array.from(new Set(keys));
    } else if (typeof this.redis.keys === 'function') {
      keys = await this.redis.keys(pattern);
    }

    const keysToDelete = exceptJti
      ? keys.filter((key) => key !== `user:sessions:${userId}:${exceptJti}`)
      : keys;

    if (keysToDelete.length > 0) {
      await this.redis.del(...keysToDelete);
    }
  }

  passwordEncripty(password: string) {
    const passwordEncripted = bcrypt.hashSync(password, 10);
    return passwordEncripted;
  }
}
