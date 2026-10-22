export interface PushMessagePayload {
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface PushSendResult {
  token: string;
  success: boolean;
  messageId?: string;
  error?: string;
  shouldRemoveToken?: boolean;
}

export interface IPushProvider {
  readonly name: string;
  isAvailable(): boolean;
  send(token: string, payload: PushMessagePayload): Promise<PushSendResult>;
  sendBatch(
    tokens: string[],
    payload: PushMessagePayload,
  ): Promise<PushSendResult[]>;
}
