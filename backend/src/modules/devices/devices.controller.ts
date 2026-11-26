import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { DevicesService } from "./devices.service";
import { RegisterDeviceDto } from "./dto/device.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";

@ApiTags("Devices")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("devices")
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Get()
  @ApiOperation({ summary: "List registered devices and device IDs" })
  async listDevices(@CurrentUser("id") userId: string) {
    const devices = await this.devicesService.listUserDevices(userId);
    return {
      message: "Devices retrieved successfully",
      data: devices,
    };
  }

  @Post("token")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Register FCM or APNs device push token" })
  async registerToken(
    @CurrentUser("id") userId: string,
    @Body() dto: RegisterDeviceDto,
  ) {
    const device = await this.devicesService.registerDevice(userId, dto);
    return {
      message: "Device push token registered",
      data: device,
    };
  }

  @Delete("token/:token")
  @ApiOperation({ summary: "Unregister device push token" })
  async unregisterToken(
    @CurrentUser("id") userId: string,
    @Param("token") token: string,
  ) {
    const result = await this.devicesService.unregisterDevice(userId, token);
    return {
      message: "Device push token unregistered",
      data: result,
    };
  }
}
