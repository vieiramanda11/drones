import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Auth, GetUser } from '../auth/decorators';
import { JwtPayload, ValidRoles } from '../auth/interfaces';
import { CreateWatchlistEntryDto } from './dto/create-watchlist-entry.dto';
import { WatchlistService } from './watchlist.service';

@ApiBearerAuth()
@ApiTags('Watchlist')
@Controller('watchlist')
export class WatchlistController {
  constructor(private readonly watchlistService: WatchlistService) {}

  @Get()
  @ApiOperation({ summary: 'GET WATCHLIST', description: 'Lista white/black list de seriais do tenant.' })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @Auth()
  findAll(@GetUser() user: JwtPayload) {
    return this.watchlistService.findAll(user.tenant_id);
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary: 'UPSERT WATCHLIST ENTRY',
    description: 'Cria/atualiza entrada por (tenant, serial). Permitido aos papéis "admin" e "operador".',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @Auth(ValidRoles.admin, ValidRoles.operador)
  upsert(@Body() createDto: CreateWatchlistEntryDto, @GetUser() user: JwtPayload) {
    return this.watchlistService.upsert(user, createDto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'DELETE WATCHLIST ENTRY',
    description: 'Remove entrada da watchlist. Permitido aos papéis "admin" e "operador".',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Not found' })
  @Auth(ValidRoles.admin, ValidRoles.operador)
  remove(@Param('id') id: string, @GetUser() user: JwtPayload) {
    return this.watchlistService.remove(user, id);
  }
}
