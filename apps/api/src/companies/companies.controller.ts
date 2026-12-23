import {
  Controller,
  Get,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  Request,
  ForbiddenException,
} from '@nestjs/common';
import { CompaniesService } from './companies.service';
import {
  UpdateCompanyDto,
  UpdateCompanyProfileDto,
} from './dto/update-company.dto';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { Role } from '../decorators/role.enum';

@Controller('companies')
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Get()
  @Roles(Role.Admin)
  @UseGuards(JwtAuthGuard, RolesGuard)
  findAll(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.companiesService.findAll(page, limit);
  }

  @Get('me')
  @Roles(Role.Company)
  @UseGuards(JwtAuthGuard, RolesGuard)
  findMe(@Request() req) {
    return this.companiesService.findOne(req.user.profileId);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async findOne(@Param('id') id: string, @Request() req: any) {
    const company = await this.companiesService.findOne(id);
    if (!company) return company;
    if (req.user.role !== Role.Admin && req.user.profileId !== id) {
      const { cnpj: _cnpj, account_id: _accountId, ...publicCompany } = company;
      return publicCompany;
    }
    return company;
  }

  @Patch('me')
  @Roles(Role.Company)
  @UseGuards(JwtAuthGuard, RolesGuard)
  updateProfile(@Request() req, @Body() updateDto: UpdateCompanyProfileDto) {
    return this.companiesService.update(req.user.profileId, updateDto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @Param('id') id: string,
    @Body() updateCompanyDto: UpdateCompanyDto,
    @Request() req,
  ) {
    if (req.user.role !== Role.Admin && req.user.profileId !== id) {
      throw new ForbiddenException('Acesso negado');
    }
    return this.companiesService.update(id, updateCompanyDto);
  }

  @Delete(':id')
  @Roles(Role.Admin)
  @UseGuards(JwtAuthGuard, RolesGuard)
  remove(@Param('id') id: string) {
    return this.companiesService.remove(id);
  }
}
