import { Controller, Get, HttpStatus, Res } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse } from "@nestjs/swagger";
import { Response } from "express";
import { SkipThrottle } from "@nestjs/throttler";
import { PrismaService } from "../../database/prisma.service";
import { Public } from "../../common/decorators/public.decorator";

@ApiTags("Health")
@SkipThrottle()
@Controller("health")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: "Liveness probe" })
  @ApiResponse({ status: 200, description: "Application is running" })
  checkLiveness() {
    return {
      status: "ok",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
  @Get("ready")
  @ApiOperation({ summary: "Readiness probe" })
  @ApiResponse({
    status: 200,
    description: "Application dependencies are healthy",
  })
  @ApiResponse({
    status: 503,
    description: "Application dependencies are unhealthy",
  })
  async checkReadiness(@Res({ passthrough: true }) res: Response) {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return {
        status: "ready",
        database: "healthy",
        timestamp: new Date().toISOString(),
      };
    } catch (error: any) {
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
      return {
        status: "unhealthy",
        database: "unreachable",
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }
}
