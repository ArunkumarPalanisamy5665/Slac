import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import { RegisterDeviceDto } from "./dto/device.dto";

@Injectable()
export class DevicesService {
  constructor(private readonly prisma: PrismaService) {}

  async registerDevice(userId: string, dto: RegisterDeviceDto) {
    const device = await this.prisma.deviceToken.upsert({
      where: { token: dto.token },
      create: {
        userId,
        token: dto.token,
        platform: dto.platform,
        lastActiveAt: new Date(),
      },
      update: {
        userId,
        platform: dto.platform,
        lastActiveAt: new Date(),
      },
    });

    return device;
  }

  async unregisterDevice(userId: string, token: string) {
    await this.prisma.deviceToken.deleteMany({
      where: {
        userId,
        token,
      },
    });

    return { unregistered: true };
  }
}
