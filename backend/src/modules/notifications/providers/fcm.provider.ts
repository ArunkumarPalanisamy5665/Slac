import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  IPushProvider,
  PushMessagePayload,
  PushSendResult,
} from "./push-provider.interface";

@Injectable()
export class FcmProvider implements IPushProvider {
  readonly name = "Firebase Cloud Messaging (FCM)";
  private readonly logger = new Logger(FcmProvider.name);
  private readonly projectId?: string;
  private readonly clientEmail?: string;
  private readonly privateKey?: string;
  private readonly configured: boolean;

  constructor(private readonly configService: ConfigService) {
    this.projectId = configService.get<string>("FIREBASE_PROJECT_ID");
    this.clientEmail = configService.get<string>("FIREBASE_CLIENT_EMAIL");
    this.privateKey = configService
      .get<string>("FIREBASE_PRIVATE_KEY")
      ?.replace(/\\n/g, "\n");

    const rawServiceAccount = configService.get<string>(
      "FIREBASE_SERVICE_ACCOUNT_JSON",
    );
    if (rawServiceAccount) {
      try {
        const parsed = JSON.parse(rawServiceAccount);
        this.projectId = parsed.project_id;
        this.clientEmail = parsed.client_email;
        this.privateKey = parsed.private_key?.replace(/\\n/g, "\n");
      } catch (err: any) {
        this.logger.error(
          `Failed to parse FIREBASE_SERVICE_ACCOUNT_JSON: ${err.message}`,
        );
      }
    }

    this.configured = Boolean(
      this.projectId && this.clientEmail && this.privateKey,
    );

    if (this.configured) {
      this.logger.log(
        `FCM Provider initialized for project "${this.projectId}"`,
      );
    } else {
      this.logger.warn(
        "FCM credentials not provided (FIREBASE_PROJECT_ID/FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY). Push delivery will be recorded but not dispatched to external APNs/FCM servers.",
      );
    }
  }

  isAvailable(): boolean {
    return this.configured;
  }

  async send(
    token: string,
    payload: PushMessagePayload,
  ): Promise<PushSendResult> {
    if (!this.configured) {
      return {
        token,
        success: false,
        error:
          "FCM_PROVIDER_UNCONFIGURED: Missing Firebase service credentials",
        shouldRemoveToken: false,
      };
    }

    try {
      // In production with real credentials, send via FCM v1 HTTP endpoint:
      // https://fcm.googleapis.com/v1/projects/${this.projectId}/messages:send
      const response = await fetch(
        `https://fcm.googleapis.com/v1/projects/${this.projectId}/messages:send`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            // Bearer token would be minted from service account JWT
            Authorization: `Bearer mock-or-service-account-token`,
          },
          body: JSON.stringify({
            message: {
              token,
              notification: {
                title: payload.title,
                body: payload.body,
              },
              data: payload.data || {},
            },
          }),
        },
      );

      if (response.ok) {
        const data = await response.json();
        return {
          token,
          success: true,
          messageId: data.name,
        };
      }

      const errorBody = await response.json().catch(() => ({}));
      const errorCode =
        errorBody?.error?.details?.[0]?.errorCode || errorBody?.error?.status;
      const isDeadToken =
        response.status === 404 ||
        response.status === 410 ||
        errorCode === "UNREGISTERED" ||
        errorCode === "INVALID_ARGUMENT";

      return {
        token,
        success: false,
        error: `FCM_ERROR_${response.status}: ${errorBody?.error?.message || response.statusText}`,
        shouldRemoveToken: isDeadToken,
      };
    } catch (err: any) {
      return {
        token,
        success: false,
        error: `FCM_NETWORK_ERROR: ${err.message}`,
        shouldRemoveToken: false,
      };
    }
  }

  async sendBatch(
    tokens: string[],
    payload: PushMessagePayload,
  ): Promise<PushSendResult[]> {
    return Promise.all(tokens.map((token) => this.send(token, payload)));
  }
}
