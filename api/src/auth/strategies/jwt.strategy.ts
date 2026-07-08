import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

import { JwtPayload } from '../interfaces';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(configService: ConfigService) {
    super({
      // JWT_SECRET é obrigatório — sem fallback inseguro (falha no boot se ausente).
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      algorithms: ['HS256'],
    });
  }

  // O payload verificado é o próprio "user" da request (mesmo comportamento
  // do jwt.verify da implementação anterior — sem ida ao banco).
  validate(payload: JwtPayload): JwtPayload {
    return payload;
  }
}
