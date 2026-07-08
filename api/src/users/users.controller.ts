import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Auth, GetUser } from '../auth/decorators';
import { JwtPayload, ValidRoles } from '../auth/interfaces';
import { CreateUserDto } from './dto/create-user.dto';
import { UsersService } from './users.service';

@ApiBearerAuth()
@ApiTags('Users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'GET ALL USERS', description: 'Lista usuários do tenant. Permitido apenas ao papel "admin".' })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @Auth(ValidRoles.admin)
  findAll(@GetUser() user: JwtPayload) {
    return this.usersService.findAll(user.tenant_id);
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'CREATE USER', description: 'Cria usuário no tenant. Permitido apenas ao papel "admin".' })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @Auth(ValidRoles.admin)
  create(@Body() createUserDto: CreateUserDto, @GetUser() user: JwtPayload) {
    return this.usersService.create(user, createUserDto);
  }
}
