import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Request,
  Query,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AccountsService } from './accounts.service';
import { CnpjValidationService } from './cnpj-validation.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { UpdateAccountDto } from './dto/update-account.dto';
import {
  type UpdatePasswordDto,
  updatePasswordSchema,
} from './dto/update-password.dto';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { Role } from '../decorators/role.enum';
import { ZodValidationPipe } from '../infra/pipes/zod-validation.pipe';

@Controller('accounts')
export class AccountsController {
  constructor(
    private readonly accountsService: AccountsService,
    private readonly cnpjValidationService: CnpjValidationService,
  ) {}

  @Post()
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  async create(@Body() createAccountDto: CreateAccountDto) {
    if (createAccountDto.role === 'COMPANY' && createAccountDto.cnpj) {
      await this.cnpjValidationService.validate(createAccountDto.cnpj);
    }
    return this.accountsService.create(createAccountDto);
  }

  @Get()
  @Roles(Role.Admin)
  @UseGuards(JwtAuthGuard, RolesGuard)
  findAll(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.accountsService.findAll(page, limit);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  findMe(@Request() req) {
    return this.accountsService.findOne(req.user.id);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  findOne(@Param('id') id: string, @Request() req) {
    if (req.user.role !== Role.Admin && req.user.id !== id) {
      throw new ForbiddenException('Acesso negado');
    }
    return this.accountsService.findOne(id);
  }

  @Patch('me/password')
  @UseGuards(JwtAuthGuard)
  updatePassword(
    @Request() req,
    @Body(new ZodValidationPipe(updatePasswordSchema))
    updateDto: UpdatePasswordDto,
  ) {
    return this.accountsService.updatePassword(req.user.id, updateDto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @Param('id') id: string,
    @Body() updateAccountDto: UpdateAccountDto,
    @Request() req,
  ) {
    if (req.user.role !== Role.Admin && req.user.id !== id) {
      throw new ForbiddenException('Acesso negado');
    }
    if (req.user.role !== Role.Admin && updateAccountDto.password) {
      throw new BadRequestException(
        'Use PATCH /accounts/me/password para alterar sua senha.',
      );
    }
    return this.accountsService.update(id, updateAccountDto);
  }

  @Delete(':id')
  @Roles(Role.Admin)
  @UseGuards(JwtAuthGuard, RolesGuard)
  remove(@Param('id') id: string) {
    return this.accountsService.remove(id);
  }
}
