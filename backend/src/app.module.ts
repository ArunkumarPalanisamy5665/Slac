import { Module, NestModule, MiddlewareConsumer } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD, APP_INTERCEPTOR, APP_FILTER } from "@nestjs/core";
import { PrismaModule } from "./database/prisma.module";
import { HealthModule } from "./modules/health/health.module";
import { AuthModule } from "./modules/auth/auth.module";
import { UsersModule } from "./modules/users/users.module";
import { WorkspacesModule } from "./modules/workspaces/workspaces.module";
import { InvitationsModule } from "./modules/invitations/invitations.module";
import { ChannelsModule } from "./modules/channels/channels.module";
import { ConversationsModule } from "./modules/conversations/conversations.module";
import { MessagesModule } from "./modules/messages/messages.module";
import { LocationsModule } from "./modules/locations/locations.module";
import { AttachmentsModule } from "./modules/attachments/attachments.module";
import { DevicesModule } from "./modules/devices/devices.module";
import { NotificationsModule } from "./modules/notifications/notifications.module";
import { SearchModule } from "./modules/search/search.module";
import { RealtimeModule } from "./modules/realtime/realtime.module";
import { EmailModule } from "./modules/email/email.module";
import { CallsModule } from "./modules/calls/calls.module";
import { MailModule } from "./modules/mail/mail.module";
import { DomainsModule } from "./modules/domains/domains.module";
import { ConversionsModule } from "./modules/conversions/conversions.module";
import { TranscriptionModule } from "./modules/transcription/transcription.module";

import { CorrelationIdMiddleware } from "./common/middleware/correlation-id.middleware";
import { JwtAuthGuard } from "./common/guards/jwt-auth.guard";
import { TransformResponseInterceptor } from "./common/interceptors/transform-response.interceptor";
import { GlobalHttpExceptionFilter } from "./common/filters/http-exception.filter";

import { ThrottlerModule, ThrottlerGuard } from "@nestjs/throttler";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: process.env.NODE_ENV === "test" ? ".env.test" : ".env",
    }),
    ThrottlerModule.forRoot([
      {
        ttl: Number(process.env.THROTTLE_TTL) || 60000,
        limit:
          Number(process.env.THROTTLE_LIMIT) ||
          (process.env.NODE_ENV === "test" ? 10000 : 1000),
      },
    ]),
    PrismaModule,
    EmailModule,
    HealthModule,
    AuthModule,
    UsersModule,
    WorkspacesModule,
    InvitationsModule,
    ChannelsModule,
    ConversationsModule,
    MessagesModule,
    LocationsModule,
    AttachmentsModule,
    DevicesModule,
    NotificationsModule,
    SearchModule,
    RealtimeModule,
    CallsModule,
    MailModule,
    DomainsModule,
    ConversionsModule,
    TranscriptionModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TransformResponseInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalHttpExceptionFilter,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CorrelationIdMiddleware).forRoutes("*");
  }
}
