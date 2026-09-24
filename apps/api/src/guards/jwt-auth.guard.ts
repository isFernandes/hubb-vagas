import {
  Injectable,
  ExecutionContext,
  UnauthorizedException,
  Inject,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Redis } from 'ioredis';
import { Observable, firstValueFrom } from 'rxjs';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const parentCanActivate = super.canActivate(context);
    const isValid =
      parentCanActivate instanceof Observable
        ? await firstValueFrom(parentCanActivate)
        : await parentCanActivate;

    if (!isValid) {
      return false;
    }

    const request = context.switchToHttp().getRequest();
    const payload = this.extractPayload(request);

    if (!payload?.sub || !payload?.jti) {
      throw new UnauthorizedException('Sessão revogada ou expirada.');
    }

    const exists = await this.redis.get(
      `user:sessions:${payload.sub}:${payload.jti}`,
    );
    if (!exists) {
      throw new UnauthorizedException('Sessão revogada ou expirada.');
    }

    return true;
  }

  private extractPayload(request: any): any {
    const authHeader = request.headers?.authorization;
    if (
      authHeader &&
      typeof authHeader === 'string' &&
      authHeader.startsWith('Bearer ')
    ) {
      const token = authHeader.substring(7).trim();
      try {
        const parts = token.split('.');
        if (parts.length === 3) {
          return JSON.parse(
            Buffer.from(parts[1], 'base64url').toString('utf-8'),
          );
        }
      } catch {
        // ignore and fallback
      }
    }

    if (request.payload) {
      return request.payload;
    }

    if (request.user) {
      return {
        sub: request.user.sub || request.user.id,
        jti: request.user.jti,
        ...request.user,
      };
    }

    return null;
  }
}

