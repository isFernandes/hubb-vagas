import {
  Controller,
  Post,
  Body,
  UseGuards,
  Request,
  Get,
  Param,
  Patch,
} from '@nestjs/common';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { Role } from '../decorators/role.enum';
import { Objective } from '@nestjs/observe';
import { ZodValidationPipe } from '../infra/pipes/zod-validation.pipe';
import { ApplicationsService } from './applications.service';
import {
  type CreateApplicationDto,
  createApplicationSchema,
} from './dto/create-application.dto';

@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Post()
  @Objective({ availability: 99.5, latency: { underMs: 800, target: 99 } })
  @Roles(Role.User)
  @UseGuards(JwtAuthGuard, RolesGuard)
  create(
    @Body(new ZodValidationPipe(createApplicationSchema))
    dto: CreateApplicationDto,
    @Request() req,
  ) {
    return this.applicationsService.apply(dto.jobId, req.user.profileId);
  }

  @Get('me')
  @Roles(Role.User)
  @UseGuards(JwtAuthGuard, RolesGuard)
  getMyApplications(@Request() req) {
    return this.applicationsService.getUserApplications(req.user.profileId);
  }

  @Get('conflicts/:jobId')
  @Roles(Role.User)
  @UseGuards(JwtAuthGuard, RolesGuard)
  checkConflicts(@Param('jobId') jobId: string, @Request() req) {
    return this.applicationsService.checkConflicts(jobId, req.user.profileId);
  }

  @Patch(':id/cancel')
  @Roles(Role.User)
  @UseGuards(JwtAuthGuard, RolesGuard)
  cancel(@Param('id') id: string, @Request() req) {
    return this.applicationsService.cancelApplication(id, req.user.profileId);
  }
}
