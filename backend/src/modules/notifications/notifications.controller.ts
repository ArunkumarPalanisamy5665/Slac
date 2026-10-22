import {
  Controller,
  Get,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { NotificationsService } from "./notifications.service";
import { UpdateNotificationPreferencesDto } from "./dto/notification.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";

@ApiTags("Notifications")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("notifications")
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: "List user notifications" })
  async listNotifications(
    @CurrentUser("id") userId: string,
    @Query("cursor") cursor?: string,
    @Query("limit") limit = 50,
  ) {
    const result = await this.notificationsService.listNotifications(
      userId,
      cursor,
      Number(limit),
    );
    return {
      message: "Notifications retrieved",
      data: result.notifications,
      meta: { nextCursor: result.nextCursor },
    };
  }

  @Patch(":notificationId/read")
  @ApiOperation({ summary: "Mark single notification as read" })
  async markRead(
    @Param("notificationId") notificationId: string,
    @CurrentUser("id") userId: string,
  ) {
    const result = await this.notificationsService.markAsRead(
      notificationId,
      userId,
    );
    return {
      message: "Notification marked as read",
      data: result,
    };
  }

  @Patch("read-all")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Mark all user notifications as read" })
  async markAllRead(@CurrentUser("id") userId: string) {
    const result = await this.notificationsService.markAllAsRead(userId);
    return {
      message: "All notifications marked as read",
      data: result,
    };
  }

  @Patch("preferences")
  @ApiOperation({ summary: "Update notification preferences" })
  async updatePreferences(
    @CurrentUser("id") userId: string,
    @Body() dto: UpdateNotificationPreferencesDto,
  ) {
    const result = await this.notificationsService.updatePreferences(
      userId,
      dto,
    );
    return {
      message: "Notification preferences updated",
      data: result,
    };
  }
}
