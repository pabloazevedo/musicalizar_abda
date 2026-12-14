import { Module } from '@nestjs/common';
import { AccessService } from '../common/access.service';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { NoticesController } from './notices.controller';
import { NoticesService } from './notices.service';

@Module({
  imports: [WhatsappModule],
  controllers: [NoticesController],
  providers: [NoticesService, AccessService],
})
export class NoticesModule {}
