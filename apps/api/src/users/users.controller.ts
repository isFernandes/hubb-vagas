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
import { UsersService } from './users.service';
import { UpdateUserDto, UpdateUserProfileDto } from './dto/update-user.dto';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { Role } from '../decorators/role.enum';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles(Role.Admin)
  @UseGuards(JwtAuthGuard, RolesGuard)
  findAll(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.usersService.findAll(page, limit);
  }

  @Get('me')
  @Roles(Role.User)
  @UseGuards(JwtAuthGuard, RolesGuard)
  findMe(@Request() req) {
    return this.usersService.findOne(req.user.profileId);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  findOne(@Param('id') id: string, @Request() req) {
    if (req.user.role !== Role.Admin && req.user.profileId !== id) {
      throw new ForbiddenException('Acesso negado');
    }
    return this.usersService.findOne(id);
  }

  @Patch('me')
  @Roles(Role.User)
  @UseGuards(JwtAuthGuard, RolesGuard)
  updateProfile(@Request() req, @Body() updateDto: UpdateUserProfileDto) {
    return this.usersService.update(req.user.profileId, updateDto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @Request() req,
  ) {
    if (req.user.role !== Role.Admin && req.user.profileId !== id) {
      throw new ForbiddenException('Acesso negado');
    }
    return this.usersService.update(id, updateUserDto);
  }

  @Delete('profile')
  @Roles(Role.User)
  @UseGuards(JwtAuthGuard, RolesGuard)
  requestAccountDeletion(@Request() req) {
    return this.usersService.requestAccountDeletion(req.user.id);
  }

  @Delete(':id')
  @Roles(Role.Admin)
  @UseGuards(JwtAuthGuard, RolesGuard)
  remove(@Param('id') id: string) {
    return this.usersService.remove(id);
  }
}
