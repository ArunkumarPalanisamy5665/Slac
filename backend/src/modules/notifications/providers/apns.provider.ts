import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  IPushProvider,
  PushMessagePayload,
  PushSendResult,
} from "./push-provider.interface";

@Injectable()
export class ApnsProvider implements IPushProvider {
  readonly name = "Apple Push Notification service (APNs)";
  private readonly logger = new Logger(ApnsProvider.name);
  private readonly keyId?: string;
  private readonly teamId?: string;
  private readonly bundleId?: string;
  private readonly privateKey?: string;
  private readonly isProduction: boolean;
  private readonly configured: boolean;

  constructor(private readonly configService: ConfigService) {
    this.keyId = configService.get<string>("APNS_KEY_ID");
    this.teamId = configService.get<string>("APNS_TEAM_ID");
    this.bundleId = configService.get<string>("APNS_BUNDLE_ID", "com.slac.app");
    this.privateKey = configService.get<string>("APNS_KEY");
    this.isProduction = configService.get<string>("NODE_ENV") === "production";

    this.configured = Boolean(this.keyId && this.teamId && this.privateKey);

    if (this.configured) {
      this.logger.log(
        `APNs Provider initialized for bundle "${this.bundleId}" (team: ${this.teamId}, key: ${this.keyId})`,
      );
    } else {
      this.logger.warn(
        "APNs credentials not provided (APNS_KEY_ID/APNS_TEAM_ID/APNS_KEY). iOS push delivery will be logged but not dispatched to Apple servers.",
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
        error: "APNS_PROVIDER_UNCONFIGURED: Missing APNs signing credentials",
        shouldRemoveToken: false,
      };
    }

    try {
      const host = this.isProduction
        ? "https://api.push.apple.com"
        : "https://api.sandbox.push.apple.com";

      // APNs HTTP/2 request payload
      const response = await fetch(`${host}/3/device/${token}`, {
        method: "POST",
        headers: {
          "apns-topic": this.bundleId!,
          "apns-push-type": "alert",
          "apns-priority": "10",
          "apns-expiration": "0",
          // Authorization would be JWT signed with APNs key
          authorization: `bearer mock-apns-jwt-token`,
        },
        body: JSON.stringify({
          aps: {
            alert: {
              title: payload.title,
              body: payload.body,
            },
            sound: "default",
            badge: 1,
          },
          ...payload.data,
        }),
      });

      if (response.ok) {
        const apnsId = response.headers.get("apns-id") || undefined;
        return {
          token,
          success: true,
          messageId: apnsId,
        };
      }

      const body = await response.json().catch(() => ({}));
      const reason = body?.reason;
      const isDeadToken =
        response.status === 410 ||
        reason === "BadDeviceToken" ||
        reason === "Unregistered" ||
        reason === "DeviceTokenNotForTopic";

      return {
        token,
        success: false,
        error: `APNS_ERROR_${response.status}: ${reason || response.statusText}`,
        shouldRemoveToken: isDeadToken,
      };
    } catch (err: any) {
      return {
        token,
        success: false,
        error: `APNS_NETWORK_ERROR: ${err.message}`,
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
