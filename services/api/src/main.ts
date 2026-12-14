import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './common/filters/api-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(helmet({ contentSecurityPolicy: false }));
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableCors({ origin: true, credentials: true });

  const http = app.getHttpAdapter().getInstance();
  http.get('/', (_req: unknown, res: { type: (t: string) => { send: (b: string) => void } }) => {
    res.type('html').send(`<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Musicalizar - Abda</title></head>
<body style="font-family:system-ui;padding:2rem">
  <h1>Musicalizar - Abda · API</h1>
  <p>A interface web está em <a href="http://localhost:8080">http://localhost:8080</a>.</p>
  <p>API base: <code>/api/v1</code></p>
</body></html>`);
  });

  const port = Number(process.env.PORT || 3000);
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`Musicalizar - Abda API on :${port}`);
}

bootstrap();
