import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../infra/prisma/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET')!,
    });
  }

  async validate(payload: {
    sub: string;
    email: string;
    role: string;
    jti?: string;
  }) {
    const account = await this.prisma.account.findUnique({
      where: { id: payload.sub },
      select: {
        status: true,
        user: { select: { id: true } },
        company: { select: { id: true } },
        adminProfile: { select: { id: true } },
      },
    });

    if (!account || account.status !== 'ACTIVE') {
      throw new UnauthorizedException('Conta inativa, suspensa ou banida.');
    }

    const profileId =
      payload.role === 'COMPANY'
        ? account.company?.id
        : payload.role === 'ADMIN'
          ? account.adminProfile?.id
          : account.user?.id;

    return {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
      profileId,
      jti: payload.jti,
    };
  }
}
