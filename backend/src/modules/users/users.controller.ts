import {
  Controller,
  Get,
  Patch,
  Delete,
  Body,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { UsersService } from "./users.service";
import { UpdateProfileDto, UpdatePrivacyDto } from "./dto/update-profile.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";

@ApiTags("Users")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("users")
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get("profile")
  @ApiOperation({ summary: "Get current user profile" })
  async getProfile(@CurrentUser("id") userId: string) {
    const profile = await this.usersService.getProfile(userId);
    return {
      message: "Profile retrieved successfully",
      data: profile,
    };
  }

  @Patch("profile")
  @ApiOperation({ summary: "Update current user profile" })
  async updateProfile(
    @CurrentUser("id") userId: string,
    @Body() dto: UpdateProfileDto,
  ) {
    const profile = await this.usersService.updateProfile(userId, dto);
    return {
      message: "Profile updated successfully",
      data: profile,
    };
  }

  @Patch("privacy")
  @ApiOperation({ summary: "Update user privacy settings" })
  async updatePrivacy(
    @CurrentUser("id") userId: string,
    @Body() dto: UpdatePrivacyDto,
  ) {
    const privacy = await this.usersService.updatePrivacy(userId, dto);
    return {
      message: "Privacy settings updated successfully",
      data: privacy,
    };
  }

  @Get("search")
  @ApiOperation({ summary: "Search reachable users in shared workspaces" })
  async searchUsers(
    @CurrentUser("id") currentUserId: string,
    @Query("q") query: string,
  ) {
    const users = await this.usersService.searchUsers(query, currentUserId);
    return {
      message: "Users retrieved",
      data: users,
    };
  }

  @Delete("account")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Deactivate current user account" })
  async deactivateAccount(@CurrentUser("id") userId: string) {
    const result = await this.usersService.deactivateAccount(userId);
    return {
      message: "Account deactivated successfully",
      data: result,
    };
  }
}
