import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { DisputesService } from './disputes.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { Role } from '../decorators/role.enum';
import { CreateDisputeDto, ResolveDisputeDto } from './dto/disputes.dto';

@Controller()
export class DisputesController {
  constructor(private readonly disputesService: DisputesService) {}

  @Get('admin/disputes')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.Admin)
  async getDisputes(
    @Query('page') page = '1',
    @Query('limit') limit = '10',
    @Query('status') status?: string,
  ) {
    return this.disputesService.getDisputes(
      Number(page),
      Number(limit),
      status || undefined,
    );
  }

  @Post('disputes')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.Company)
  async createDispute(
    @Request() req: any,
    @Body() body: CreateDisputeDto,
  ) {
    const companyAccountId = req.user.id;
    return this.disputesService.createDispute(
      body.transactionId,
      body.reason,
      companyAccountId,
    );
  }

  @Post('admin/disputes/:id/resolve')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.Admin)
  async resolveDispute(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: ResolveDisputeDto,
  ) {
    const adminId = req.user.id;
    return this.disputesService.resolveDispute(id, body.action, adminId);
  }
}
