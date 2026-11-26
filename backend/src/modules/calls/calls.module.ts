import { Module } from "@nestjs/common";
import { CallsController } from "./calls.controller";
import { CallsService } from "./calls.service";
import { RealtimeModule } from "../realtime/realtime.module";
import { PrismaModule } from "../../database/prisma.module";

@Module({
  imports: [PrismaModule, RealtimeModule],
  controllers: [CallsController],
  providers: [CallsService],
  exports: [CallsService],
})
export class CallsModule {}
