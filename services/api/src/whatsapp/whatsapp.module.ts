import { Module } from '@nestjs/common';
import { createWhatsAppGatewayFromEnv, WHATSAPP_GATEWAY } from './whatsapp.gateway';
import { MessageWorkerService } from './message-worker.service';

@Module({
  providers: [
    {
      provide: WHATSAPP_GATEWAY,
      useFactory: () => createWhatsAppGatewayFromEnv(),
    },
    MessageWorkerService,
  ],
  exports: [MessageWorkerService, WHATSAPP_GATEWAY],
})
export class WhatsappModule {}
