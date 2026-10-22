import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from "@nestjs/common";
import { Observable } from "rxjs";
import { map } from "rxjs/operators";
import { Request } from "express";

export interface StandardResponse<T> {
  success: boolean;
  message: string;
  data: T;
  meta: Record<string, any>;
}

@Injectable()
export class TransformResponseInterceptor<T> implements NestInterceptor<
  T,
  StandardResponse<T>
> {
  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<StandardResponse<T>> {
    const request = context.switchToHttp().getRequest<Request>();
    const requestId = (request as any)?.requestId || "unknown-request-id";

    return next.handle().pipe(
      map((result) => {
        // If controller explicitly supplied a standard response structure
        if (
          result &&
          typeof result === "object" &&
          "success" in result &&
          "data" in result
        ) {
          return {
            success: result.success,
            message: result.message || "Operation successful",
            data: result.data,
            meta: {
              requestId,
              ...(result.meta || {}),
            },
          };
        }

        let message = "Operation successful";
        let data = result;
        let extraMeta: Record<string, any> = {};

        if (
          result &&
          typeof result === "object" &&
          !Array.isArray(result) &&
          "message" in result &&
          "data" in result
        ) {
          message = result.message;
          data = result.data;
          if (result.meta) {
            extraMeta = result.meta;
          }
        }

        return {
          success: true,
          message,
          data: data !== undefined ? data : null,
          meta: {
            requestId,
            ...extraMeta,
          },
        };
      }),
    );
  }
}
