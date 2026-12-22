import {
  Controller,
  Get,
  Delete,
  Param,
  UseGuards,
  Request,
  UnauthorizedException,
  Inject,
} from '@nestjs/common';
import { Redis } from 'ioredis';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';

export interface ActiveSession {
  jti: string;
  ip: string;
  userAgent: string;
  createdAt: string;
  isCurrent?: boolean;
}

@Controller('auth/sessions')
@UseGuards(JwtAuthGuard)
export class SessionsController {
  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {}

  @Get()
  async getSessions(@Request() req: any): Promise<ActiveSession[]> {
    const userId = req.user?.id || req.user?.sub;
    if (!userId) {
      throw new UnauthorizedException('Usuário não autenticado.');
    }

    const currentJti = this.extractJti(req);
    const pattern = `user:sessions:${userId}:*`;
    const keys = await this.scanKeys(pattern);

    if (!keys || keys.length === 0) {
      return [];
    }

    const sessions: ActiveSession[] = [];
    for (const key of keys) {
      const dataStr = await this.redis.get(key);
      if (!dataStr) continue;

      try {
        const data = JSON.parse(dataStr);
        const prefix = `user:sessions:${userId}:`;
        const jti = key.startsWith(prefix)
          ? key.slice(prefix.length)
          : key.split(':').pop()!;

        sessions.push({
          jti,
          ip: data.ip || 'unknown',
          userAgent: data.userAgent || 'unknown',
          createdAt: data.createdAt,
          isCurrent: currentJti ? jti === currentJti : false,
        });
      } catch {
        // Skip keys with invalid JSON
      }
    }

    sessions.sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return timeB - timeA;
    });

    return sessions;
  }

  @Delete()
  async revokeAllSessions(
    @Request() req: any,
  ): Promise<{ message: string }> {
    const userId = req.user?.id || req.user?.sub;
    if (!userId) {
      throw new UnauthorizedException('Usuário não autenticado.');
    }

    const includeCurrent = req.query?.includeCurrent === 'true';
    const currentJti = includeCurrent ? undefined : this.extractJti(req);
    const pattern = `user:sessions:${userId}:*`;
    const keys = await this.scanKeys(pattern);
    const keysToDelete = currentJti
      ? keys.filter((key) => key !== `user:sessions:${userId}:${currentJti}`)
      : keys;

    if (keysToDelete.length > 0) {
      await this.redis.del(...keysToDelete);
    }

    return {
      message: includeCurrent
        ? 'Todas as sessões foram revogadas.'
        : 'Todas as outras sessões foram revogadas.',
    };
  }

  @Delete(':jti')
  async revokeSession(
    @Param('jti') jti: string,
    @Request() req: any,
  ): Promise<{ message: string }> {
    const userId = req.user?.id || req.user?.sub;
    if (!userId) {
      throw new UnauthorizedException('Usuário não autenticado.');
    }

    const cleanJti = jti.includes(':') ? jti.split(':').pop()! : jti;
    const targetKey = `user:sessions:${userId}:${cleanJti}`;
    await this.redis.del(targetKey);

    return { message: 'Sessão revogada com sucesso.' };
  }

  private async scanKeys(pattern: string): Promise<string[]> {
    if (typeof this.redis.scan === 'function') {
      let cursor = '0';
      const keys: string[] = [];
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
      return Array.from(new Set(keys));
    }

    if (typeof this.redis.keys === 'function') {
      return await this.redis.keys(pattern);
    }

    return [];
  }

  private extractJti(req: any): string | undefined {
    if (req.user?.jti) {
      return req.user.jti;
    }
    const authHeader = req.headers?.authorization;
    if (
      authHeader &&
      typeof authHeader === 'string' &&
      authHeader.startsWith('Bearer ')
    ) {
      try {
        const token = authHeader.substring(7).trim();
        const parts = token.split('.');
        if (parts.length === 3) {
          const payload = JSON.parse(
            Buffer.from(parts[1], 'base64url').toString('utf-8'),
          );
          return payload.jti;
        }
      } catch {
        // ignore error
      }
    }
    return undefined;
  }
}
