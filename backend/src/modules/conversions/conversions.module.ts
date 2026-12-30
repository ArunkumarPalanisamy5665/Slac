import { Module } from "@nestjs/common";
import { ConversionsController } from "./conversions.controller";
import { ConversionsService } from "./conversions.service";
import { MailModule } from "../mail/mail.module";
import { RealtimeModule } from "../realtime/realtime.module";

@Module({
  imports: [MailModule, RealtimeModule],
  controllers: [ConversionsController],
  providers: [ConversionsService],
  exports: [ConversionsService],
})
export class ConversionsModule {}
