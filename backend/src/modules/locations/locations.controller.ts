import {
  Controller,
  Post,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { LocationsService } from "./locations.service";
import { ShareLocationDto, NearbyDiscoveryOptInDto } from "./dto/location.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";

@ApiTags("Locations")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("locations")
export class LocationsController {
  constructor(private readonly locationsService: LocationsService) {}

  @Post("share")
  @ApiOperation({
    summary:
      "Share explicit point-in-time location into channel or conversation",
  })
  async shareLocation(
    @CurrentUser("id") userId: string,
    @Body() dto: ShareLocationDto,
  ) {
    const message = await this.locationsService.shareLocation(userId, dto);
    return {
      message: "Location shared successfully",
      data: message,
    };
  }

  @Post("nearby/opt-in")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Opt in or out of temporary nearby discovery" })
  async setNearbyDiscovery(
    @CurrentUser("id") userId: string,
    @Body() dto: NearbyDiscoveryOptInDto,
  ) {
    const result = await this.locationsService.setNearbyDiscovery(userId, dto);
    return {
      message: "Nearby discovery preferences updated",
      data: result,
    };
  }
}
