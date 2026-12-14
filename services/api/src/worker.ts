import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { MessageWorkerService } from './whatsapp/message-worker.service';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const worker = app.get(MessageWorkerService);
  const intervalMs = Number(process.env.WORKER_INTERVAL_MS || 5000);

  // eslint-disable-next-line no-console
  console.log(`Musicalizar - Abda WhatsApp worker every ${intervalMs}ms`);

  const tick = async () => {
    try {
      const n = await worker.processBatch();
      if (n > 0) {
        // eslint-disable-next-line no-console
        console.log(`processed ${n} jobs`);
      }
    } catch (err) {
      console.error(err);
    }
  };

  await tick();
  setInterval(tick, intervalMs);
}

bootstrap();
