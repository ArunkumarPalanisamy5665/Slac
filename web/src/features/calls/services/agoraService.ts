"use client";

import type {
  IAgoraRTCClient,
  IMicrophoneAudioTrack,
  ICameraVideoTrack,
  ILocalVideoTrack,
  IAgoraRTCRemoteUser,
  UID,
} from "agora-rtc-sdk-ng";

export interface RemoteParticipantMedia {
  uid: UID;
  hasAudio: boolean;
  hasVideo: boolean;
  user: IAgoraRTCRemoteUser;
}

export type AgoraEventCallback = (
  event:
    | "joined"
    | "local-audio-published"
    | "local-video-published"
    | "user-joined"
    | "user-left"
    | "user-published"
    | "user-unpublished"
    | "token-expiring"
    | "connection-changed"
    | "volume-indicator"
    | "screenshare-ended",
  data?: any,
) => void;

class AgoraService {
  private client: IAgoraRTCClient | null = null;
  private localAudioTrack: IMicrophoneAudioTrack | null = null;
  private localVideoTrack: ICameraVideoTrack | null = null;
  private localScreenTrack: ILocalVideoTrack | null = null;
  private remoteUsers: Map<UID, IAgoraRTCRemoteUser> = new Map();
  private eventListeners: Set<AgoraEventCallback> = new Set();
  private isJoined = false;

  private async getAgoraRTC() {
    const AgoraRTC = (await import("agora-rtc-sdk-ng")).default;
    // Set Agora logging level to WARNING in production, INFO in dev
    AgoraRTC.setLogLevel(process.env.NODE_ENV === "production" ? 2 : 1);
    return AgoraRTC;
  }

  public getClient(): IAgoraRTCClient | null {
    return this.client;
  }

  public getLocalAudioTrack(): IMicrophoneAudioTrack | null {
    return this.localAudioTrack;
  }

  public getLocalVideoTrack(): ICameraVideoTrack | null {
    return this.localVideoTrack;
  }

  public hasCameraTrack(): boolean {
    return Boolean(this.localVideoTrack);
  }

  public getLocalScreenTrack(): ILocalVideoTrack | null {
    return this.localScreenTrack;
  }

  public isScreenSharing(): boolean {
    return Boolean(this.localScreenTrack);
  }

  public getRemoteUsers(): IAgoraRTCRemoteUser[] {
    return Array.from(this.remoteUsers.values());
  }

  public subscribeEvents(cb: AgoraEventCallback): () => void {
    this.eventListeners.add(cb);
    return () => {
      this.eventListeners.delete(cb);
    };
  }

  private notify(
    event: Parameters<AgoraEventCallback>[0],
    data?: any,
  ) {
    this.eventListeners.forEach((cb) => {
      try {
        cb(event, data);
      } catch (err) {
        console.error("[AgoraService] Callback error:", err);
      }
    });
  }

  /**
   * Initializes Agora Client and Joins the RTC channel.
   */
  public async join(params: {
    appId: string;
    channelName: string;
    token: string;
    uid: number;
    withVideo?: boolean;
    onTokenExpiring?: () => Promise<string>;
  }) {
    if (this.isJoined) {
      await this.leave();
    }

    const AgoraRTC = await this.getAgoraRTC();

    this.client = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
    this.remoteUsers.clear();

    // Enable active speaker volume indicator
    try {
      this.client.enableAudioVolumeIndicator();
      this.client.on("volume-indicator", (volumes) => {
        this.notify("volume-indicator", volumes);
      });
    } catch (err) {
      console.warn("[AgoraService] Volume indicator enable failed:", err);
    }

    // Setup client event listeners
    this.client.on("user-published", async (user, mediaType) => {
      if (!this.client) return;
      try {
        await this.client.subscribe(user, mediaType);
        this.remoteUsers.set(user.uid, user);

        if (mediaType === "audio" && user.audioTrack) {
          try {
            const playRes = user.audioTrack.play() as any;
            if (playRes && typeof playRes.catch === "function") {
              playRes.catch(() => {});
            }
          } catch {}
        }

        this.notify("user-published", { user, mediaType });
      } catch (err) {
        console.error("[AgoraService] Subscribe error:", err);
      }
    });

    this.client.on("user-unpublished", (user, mediaType) => {
      this.notify("user-unpublished", { user, mediaType });
    });

    this.client.on("user-joined", (user) => {
      this.remoteUsers.set(user.uid, user);
      this.notify("user-joined", { user });
    });

    this.client.on("user-left", (user) => {
      this.remoteUsers.delete(user.uid);
      this.notify("user-left", { user });
    });

    this.client.on("connection-state-change", (curState, revState, reason) => {
      this.notify("connection-changed", { curState, revState, reason });
    });

    this.client.on("token-privilege-will-expire", async () => {
      this.notify("token-expiring");
      if (params.onTokenExpiring && this.client) {
        try {
          const newToken = await params.onTokenExpiring();
          await this.client.renewToken(newToken);
          console.log("[AgoraService] RTC Token renewed successfully.");
        } catch (err) {
          console.error("[AgoraService] Token renewal failed:", err);
        }
      }
    });

    // Join Agora channel
    try {
      await this.client.join(params.appId, params.channelName, params.token || null, params.uid);
      this.isJoined = true;
      this.notify("joined", { channelName: params.channelName, uid: params.uid });
    } catch (err: any) {
      console.error("[AgoraService] Failed to join channel:", err);
      throw err;
    }

    // Helper to capture track with a timeout to avoid Safari/macOS device lock freezes
    const captureWithTimeout = async <T>(factory: () => Promise<T>, timeoutMs = 3000): Promise<T | null> => {
      let timer: any;
      const timeoutPromise = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      });
      try {
        const res = await Promise.race([factory(), timeoutPromise]);
        clearTimeout(timer);
        return res;
      } catch (err) {
        clearTimeout(timer);
        console.warn("[AgoraService] Capture error:", err);
        return null;
      }
    };

    // Capture & publish local audio in background with timeout protection
    captureWithTimeout(() =>
      AgoraRTC.createMicrophoneAudioTrack({
        AEC: true,
        ANS: true,
        AGC: true,
      }),
    ).then(async (audioTrack) => {
      if (audioTrack && this.client && this.isJoined) {
        this.localAudioTrack = audioTrack;
        try {
          await this.client.publish([this.localAudioTrack]);
          this.notify("local-audio-published", { track: audioTrack });
        } catch (e) {
          console.warn("[AgoraService] Publish audio failed:", e);
        }
      }
    });

    // Capture & publish local video if requested
    if (params.withVideo) {
      captureWithTimeout(() =>
        AgoraRTC.createCameraVideoTrack({
          encoderConfig: "480p_1",
        }),
      ).then(async (videoTrack) => {
        if (videoTrack && this.client && this.isJoined) {
          this.localVideoTrack = videoTrack;
          try {
            await this.client.publish([this.localVideoTrack]);
            this.notify("local-video-published", { track: videoTrack });
          } catch (e) {
            console.warn("[AgoraService] Publish video failed:", e);
          }
        }
      });
    }

    return {
      client: this.client,
      localAudioTrack: this.localAudioTrack,
      localVideoTrack: this.localVideoTrack,
    };
  }

  /**
   * Toggle microphone mute / unmute
   */
  public async setAudioMuted(muted: boolean) {
    if (this.localAudioTrack) {
      await this.localAudioTrack.setEnabled(!muted);
    }
  }

  /**
   * Toggle camera on / off
   */
  public async setVideoEnabled(enabled: boolean) {
    const AgoraRTC = await this.getAgoraRTC();

    if (enabled) {
      if (this.localVideoTrack) {
        await this.localVideoTrack.setEnabled(true);
      } else if (this.client && this.isJoined) {
        try {
          this.localVideoTrack = await AgoraRTC.createCameraVideoTrack({
            encoderConfig: "480p_1",
          });
          await this.client.publish([this.localVideoTrack]);
        } catch (err) {
          console.error("[AgoraService] Failed to create video track:", err);
          throw err;
        }
      }
    } else {
      if (this.localVideoTrack) {
        await this.localVideoTrack.setEnabled(false);
      }
    }
  }

  private currentLocalElement: HTMLElement | null = null;
  private currentRemoteElement: HTMLElement | null = null;

  /**
   * Play local video track inside an HTML container
   */
  public playLocalVideo(element: HTMLElement) {
    if (!this.localVideoTrack) return;
    if (this.currentLocalElement === element && this.localVideoTrack.isPlaying) {
      return;
    }
    this.currentLocalElement = element;
    try {
      if (this.localVideoTrack.isPlaying) {
        try {
          this.localVideoTrack.stop();
        } catch {}
      }
      const res = this.localVideoTrack.play(element, { mirror: true }) as any;
      if (res && typeof res.catch === "function") {
        res.catch(() => {});
      }
    } catch (err: any) {
      if (err?.name !== "AbortError" && !err?.message?.includes("aborted")) {
        console.warn("[AgoraService] playLocalVideo error:", err);
      }
    }
  }

  /**
   * Play remote video track inside an HTML container
   */
  public playRemoteVideo(element: HTMLElement, uid?: UID) {
    let targetUser: IAgoraRTCRemoteUser | undefined;
    if (uid !== undefined) {
      targetUser = this.remoteUsers.get(uid);
    } else {
      targetUser = Array.from(this.remoteUsers.values()).find((u) => u.hasVideo && u.videoTrack);
    }

    if (!targetUser?.videoTrack) return;
    if (this.currentRemoteElement === element && targetUser.videoTrack.isPlaying) {
      return;
    }
    this.currentRemoteElement = element;
    try {
      if (targetUser.videoTrack.isPlaying) {
        try {
          targetUser.videoTrack.stop();
        } catch {}
      }
      const res = targetUser.videoTrack.play(element) as any;
      if (res && typeof res.catch === "function") {
        res.catch(() => {});
      }
    } catch (err: any) {
      if (err?.name !== "AbortError" && !err?.message?.includes("aborted")) {
        console.warn("[AgoraService] playRemoteVideo error:", err);
      }
    }
  }

  /**
   * Start screen sharing track and publish to channel
   */
  public async startScreenShare(): Promise<ILocalVideoTrack> {
    if (!this.client || !this.isJoined) {
      throw new Error("Must join channel before starting screen share");
    }
    const AgoraRTC = await this.getAgoraRTC();
    try {
      const screenResult = await AgoraRTC.createScreenVideoTrack(
        {
          encoderConfig: "1080p_1",
        },
        "disable",
      );

      const screenTrack = Array.isArray(screenResult) ? screenResult[0] : screenResult;
      this.localScreenTrack = screenTrack;

      // Listen for browser native stop-sharing button
      screenTrack.on("track-ended", async () => {
        await this.stopScreenShare();
        this.notify("screenshare-ended");
      });

      // Unpublish camera track if active to prioritize screen share
      if (this.localVideoTrack) {
        try {
          await this.client.unpublish([this.localVideoTrack]);
        } catch {}
      }

      await this.client.publish([screenTrack]);
      return screenTrack;
    } catch (err: any) {
      console.warn("[AgoraService] Screen share failed or was cancelled:", err);
      throw err;
    }
  }

  /**
   * Stop screen sharing and restore camera if previously enabled
   */
  public async stopScreenShare() {
    if (this.localScreenTrack) {
      if (this.client && this.isJoined) {
        try {
          await this.client.unpublish([this.localScreenTrack]);
        } catch {}
      }
      try {
        this.localScreenTrack.stop();
        this.localScreenTrack.close();
      } catch {}
      this.localScreenTrack = null;

      // Restore camera video track if present and enabled
      if (this.localVideoTrack && this.client && this.isJoined && this.localVideoTrack.enabled) {
        try {
          await this.client.publish([this.localVideoTrack]);
        } catch {}
      }
    }
  }

  /**
   * Play local screen track in an HTML container
   */
  public playScreenTrack(element: HTMLElement) {
    if (this.localScreenTrack) {
      try {
        this.localScreenTrack.stop();
      } catch {}
      try {
        const res = this.localScreenTrack.play(element) as any;
        if (res && typeof res.catch === "function") {
          res.catch(() => {});
        }
      } catch {}
    }
  }

  /**
   * Leave channel and release all camera, screen and microphone tracks.
   */
  public async leave() {
    this.isJoined = false;

    if (this.localScreenTrack) {
      try {
        this.localScreenTrack.stop();
        this.localScreenTrack.close();
      } catch {}
      this.localScreenTrack = null;
    }

    if (this.localAudioTrack) {
      this.localAudioTrack.stop();
      this.localAudioTrack.close();
      this.localAudioTrack = null;
    }

    if (this.localVideoTrack) {
      this.localVideoTrack.stop();
      this.localVideoTrack.close();
      this.localVideoTrack = null;
    }

    if (this.client) {
      try {
        await this.client.leave();
      } catch (err) {
        console.warn("[AgoraService] Leave error:", err);
      }
      this.client.removeAllListeners();
      this.client = null;
    }

    this.remoteUsers.clear();
  }
}

export const agoraService = new AgoraService();

