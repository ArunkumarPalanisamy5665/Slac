import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { Request, Response } from "express";
import { Prisma } from "@prisma/client";

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const requestId = (request as any)?.requestId || "unknown-request-id";

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = "An unexpected server error occurred";
    let code = "INTERNAL_ERROR";
    let details: any = null;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();

      if (typeof res === "string") {
        message = res;
      } else if (typeof res === "object" && res !== null) {
        const resObj = res as Record<string, any>;
        message = resObj.message || exception.message;
        if (Array.isArray(resObj.message)) {
          code = "VALIDATION_ERROR";
          message = "Validation failed";
          details = resObj.message.map((msg: string) => {
            const field =
              typeof msg === "string" ? msg.split(" ")[0] : undefined;
            return {
              field,
              message: msg,
            };
          });
        } else if (resObj.error) {
          code = resObj.code || this.mapStatusToErrorCode(status);
          details = resObj.details || null;
        }
      }
      code =
        code === "INTERNAL_ERROR" ? this.mapStatusToErrorCode(status) : code;
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      switch (exception.code) {
        case "P2002": {
          status = HttpStatus.CONFLICT;
          code = "CONFLICT";
          const target = (exception.meta?.target as string[]) || [];
          message = `Unique constraint violation on field(s): ${target.join(", ")}`;
          details = { fields: target };
          break;
        }
        case "P2025": {
          status = HttpStatus.NOT_FOUND;
          code = "NOT_FOUND";
          message = "The requested resource was not found";
          break;
        }
        case "P2003": {
          status = HttpStatus.BAD_REQUEST;
          code = "FOREIGN_KEY_VIOLATION";
          message = "Related resource could not be found or referenced";
          break;
        }
        default: {
          status = HttpStatus.BAD_REQUEST;
          code = "DATABASE_ERROR";
          message = "Database operation failed";
          break;
        }
      }
    } else if (exception instanceof Error) {
      this.logger.error(
        `[${requestId}] Unhandled exception: ${exception.message}`,
        exception.stack,
      );
    }

    response.status(status).json({
      success: false,
      message,
      error: {
        code,
        details,
      },
      meta: {
        requestId,
      },
    });
  }

  private mapStatusToErrorCode(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return "VALIDATION_ERROR";
      case HttpStatus.UNAUTHORIZED:
        return "UNAUTHORIZED";
      case HttpStatus.FORBIDDEN:
        return "FORBIDDEN";
      case HttpStatus.NOT_FOUND:
        return "NOT_FOUND";
      case HttpStatus.CONFLICT:
        return "CONFLICT";
      case HttpStatus.TOO_MANY_REQUESTS:
        return "RATE_LIMITED";
      case HttpStatus.GONE:
        return "GONE";
      default:
        return "INTERNAL_ERROR";
    }
  }
}
