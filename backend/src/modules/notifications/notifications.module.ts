import { Module } from "@nestjs/common";
import { NotificationsService } from "./notifications.service";
import { NotificationsController } from "./notifications.controller";
import { FcmProvider } from "./providers/fcm.provider";
import { ApnsProvider } from "./providers/apns.provider";
import { RealtimeModule } from "../realtime/realtime.module";

@Module({
  imports: [RealtimeModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, FcmProvider, ApnsProvider],
  exports: [NotificationsService, FcmProvider, ApnsProvider],
})
export class NotificationsModule {}
