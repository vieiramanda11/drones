import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Auth, GetUser } from '../auth/decorators';
import { JwtPayload } from '../auth/interfaces';
import { NetworkSearchQueryDto } from './dto/network-search-query.dto';
import { NetworkService } from './network.service';

@ApiBearerAuth()
@ApiTags('Network')
@Controller('network')
export class NetworkController {
  constructor(private readonly networkService: NetworkService) {}

  @Get('search')
  @ApiOperation({
    summary: 'SEARCH NATIONAL NETWORK',
    description:
      'Busca histórico de um serial em toda a rede (todos os tenants); sites de outros clientes saem anonimizados.',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @Auth()
  search(@Query() query: NetworkSearchQueryDto, @GetUser() user: JwtPayload) {
    return this.networkService.search(user, query.serial);
  }
}
