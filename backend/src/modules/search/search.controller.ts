import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { SearchService } from "./search.service";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { WorkspaceRoleGuard } from "../../common/guards/workspace-role.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";

@ApiTags("Search")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, WorkspaceRoleGuard)
@Controller("workspaces/:workspaceId/search")
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  @ApiOperation({
    summary: "Search authorized channels, messages, and members",
  })
  async search(
    @Param("workspaceId") workspaceId: string,
    @CurrentUser("id") userId: string,
    @Query("q") query: string,
  ) {
    const results = await this.searchService.searchAll(
      workspaceId,
      userId,
      query,
    );
    return {
      message: "Search completed",
      data: results,
    };
  }
}
