import { ForbiddenException, Injectable } from '@nestjs/common';

import { RedisService } from '../redis/redis.service';
import { SitesService } from '../sites/sites.service';

@Injectable()
export class LiveService {
  constructor(
    private readonly redis: RedisService,
    private readonly sitesService: SitesService
  ) {}

  // snapshot de trilhas ao vivo (carga inicial do mapa)
  async snapshot(tenantId: string, siteId: string) {
    if (!(await this.sitesService.ownSite(tenantId, siteId))) {
      throw new ForbiddenException('site de outro tenant');
    }
    const h = await this.redis.hgetall(`live:tracks:${siteId}`);
    return { tracks: Object.values(h).map(v => JSON.parse(v)) };
  }
}
