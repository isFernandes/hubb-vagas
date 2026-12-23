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
} from '@nestjs/common';
import { JobsService } from './jobs.service';
import { type CreateJobDto, createJobSchema } from './dto/create-job.dto';
import { type UpdateJobDto, updateJobSchema } from './dto/update-job.dto';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../guards/optional-jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { Role } from '../decorators/role.enum';
import { Objective } from '@nestjs/observe';
import { ZodValidationPipe } from '../infra/pipes/zod-validation.pipe';
import { JobStatus } from '../infra/prisma/generated/client';

@Controller('jobs')
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Post()
  @Roles(Role.Company)
  @UseGuards(JwtAuthGuard, RolesGuard)
  create(
    @Body(new ZodValidationPipe(createJobSchema)) createJobDto: CreateJobDto,
    @Request() req,
  ) {
    return this.jobsService.create(
      createJobDto,
      req.user.profileId,
      req.user.id,
    );
  }

  @Get()
  @Objective({ availability: 99.9, latency: { underMs: 500, target: 99 } })
  @UseGuards(OptionalJwtAuthGuard)
  async findAll(
    @Query('location') location?: string,
    @Query('contractType') contractType?: string,
    @Query('companyId') companyId?: string,
    @Query('search') search?: string,
    @Query('latitude') latitude?: number,
    @Query('longitude') longitude?: number,
    @Query('radius') radius?: number,
    @Request() req?,
  ) {
    let status: JobStatus | undefined = JobStatus.PUBLISHED; // default for Candidates / User

    if (
      req?.user?.role === Role.Admin ||
      (req?.user?.role === Role.Company && companyId === req.user.profileId)
    ) {
      status = undefined; // Only admin or a company querying its own jobs may see non-PUBLISHED statuses
    }

    return this.jobsService.findAll({
      location,
      contractType,
      companyId,
      search,
      status,
      latitude,
      longitude,
      radius,
    });
  }

  @Get(':id')
  @Objective({ availability: 99.9, latency: { underMs: 300, target: 99 } })
  @UseGuards(OptionalJwtAuthGuard)
  findOne(@Param('id') id: string, @Request() req?) {
    return this.jobsService.findOne(id, req?.user);
  }

  @Patch(':id')
  @Roles(Role.Company, Role.Admin)
  @UseGuards(JwtAuthGuard, RolesGuard)
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateJobSchema)) updateJobDto: UpdateJobDto,
    @Request() req,
  ) {
    return this.jobsService.update(
      id,
      updateJobDto,
      req.user.profileId,
      req.user.id,
      req.user.role === Role.Admin,
    );
  }

  @Patch(':jobId/applications/:appId/approve')
  @Roles(Role.Company)
  @UseGuards(JwtAuthGuard, RolesGuard)
  approveApplication(
    @Param('jobId') jobId: string,
    @Param('appId') appId: string,
    @Request() req,
  ) {
    return this.jobsService.approveApplication(
      jobId,
      appId,
      req.user.profileId,
    );
  }

  @Delete(':id')
  @Roles(Role.Company, Role.Admin)
  @UseGuards(JwtAuthGuard, RolesGuard)
  remove(@Param('id') id: string, @Request() req) {
    return this.jobsService.remove(
      id,
      req.user.profileId,
      req.user.role === Role.Admin,
    );
  }
}
