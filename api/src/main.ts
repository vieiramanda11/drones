import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { AppModule } from './app.module';
import { HttpErrorFilter } from './common/filters/http-error.filter';

export async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });

  app.setGlobalPrefix('api', { exclude: ['health'] });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    })
  );

  // respostas de erro no formato { error: string } (contrato do frontend)
  app.useGlobalFilters(new HttpErrorFilter());

  // Swagger Configuration --------------------------------
  const config = new DocumentBuilder()
    .setTitle('API — Plataforma de Monitoramento de Espaço Aéreo')
    .setDescription(
      'Camada A (casca SaaS): auth JWT, RBAC, CRUD, incidentes, replay e laudo-evidência com hash.'
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);
  // End Swagger Configurations ---------------------------

  // frontend Next.js chama direto em http://localhost:8080
  app.enableCors({ origin: true });

  const port = Number(process.env.PORT || 8080);
  await app.listen(port, '0.0.0.0');
  Logger.log(`[api] escutando :${port}`);
}
bootstrap();
