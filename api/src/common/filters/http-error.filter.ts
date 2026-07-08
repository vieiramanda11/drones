import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { Response } from 'express';

/**
 * Mantém o contrato de erro da implementação anterior (Fastify):
 * toda resposta de erro tem o shape `{ error: string }`.
 */
@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      let message: string;
      if (typeof body === 'string') {
        message = body;
      } else {
        const m = (body as { message?: string | string[] }).message;
        message = Array.isArray(m) ? m[0] : (m ?? exception.message);
      }
      res.status(status).json({ error: message });
      return;
    }

    this.logger.error(exception instanceof Error ? (exception.stack ?? exception.message) : exception);
    res.status(500).json({ error: 'erro interno' });
  }
}
