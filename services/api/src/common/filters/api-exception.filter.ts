import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const message =
        typeof body === 'string'
          ? body
          : ((body as { message?: string | string[] }).message ?? exception.message);
      const code =
        typeof body === 'object' && body && 'code' in body
          ? String((body as { code: string }).code)
          : status === HttpStatus.UNAUTHORIZED
            ? 'UNAUTHORIZED'
            : status === HttpStatus.FORBIDDEN
              ? 'FORBIDDEN'
              : status === HttpStatus.NOT_FOUND
                ? 'NOT_FOUND'
                : status === HttpStatus.CONFLICT
                  ? 'CONFLICT'
                  : status === HttpStatus.TOO_MANY_REQUESTS
                    ? 'RATE_LIMITED'
                    : 'VALIDATION_ERROR';

      response.status(status).json({
        error: {
          code,
          message: Array.isArray(message) ? message.join('; ') : message,
          details: typeof body === 'object' ? body : undefined,
        },
      });
      return;
    }

    console.error(exception);
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      error: { code: 'INTERNAL_ERROR', message: 'Unexpected error' },
    });
  }
}
