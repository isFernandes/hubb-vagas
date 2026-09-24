import { Injectable, UnauthorizedException, Inject } from '@nestjs/common';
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
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const profileId =
      user.role === 'COMPANY' ? user.company?.id : user.user?.id;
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
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        profileId: profileId,
      },
    };
  }

  passwordEncripty(password: string) {
    const passwordEncripted = bcrypt.hashSync(password, 10);
    return passwordEncripted;
  }
}
