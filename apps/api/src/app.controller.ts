import {
  Controller,
  Get,
  Inject,
  Optional,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import type Redis from 'ioredis';
import { AppService } from './app.service';
import { PrismaService } from './infra/prisma/prisma.service';
import { Roles } from './decorators/roles.decorator';
import { Role } from './decorators/role.enum';
import { RolesGuard } from './guards/roles.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() @Inject('REDIS_CLIENT') private readonly redis?: Redis,
  ) {}

  @Get('health')
  async getHealth() {
    try {
      if (this.prisma && typeof this.prisma.$queryRaw === 'function') {
        await this.prisma.$queryRaw`SELECT 1`;
      }
      if (this.redis && typeof this.redis.ping === 'function') {
        await this.redis.ping();
      }
      return {
        status: 'ok',
        timestamp: new Date().toISOString(),
      };
    } catch {
      throw new ServiceUnavailableException({
        status: 'error',
        timestamp: new Date().toISOString(),
      });
    }
  }

  @Get()
  @Roles(Role.Admin)
  @UseGuards(JwtAuthGuard, RolesGuard)
  getHello(): string {
    return this.appService.getHello();
  }
}
