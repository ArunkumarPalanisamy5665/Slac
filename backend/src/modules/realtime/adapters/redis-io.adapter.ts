import { IoAdapter } from "@nestjs/platform-socket.io";
import { ServerOptions } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { createClient } from "redis";
import { Logger, INestApplicationContext } from "@nestjs/common";

export class RedisIoAdapter extends IoAdapter {
  private readonly redisLogger = new Logger(RedisIoAdapter.name);
  private adapterConstructor: ReturnType<typeof createAdapter> | null = null;
  private pubClient: ReturnType<typeof createClient> | null = null;
  private subClient: ReturnType<typeof createClient> | null = null;

  constructor(appOrHttpServer: INestApplicationContext | any) {
    super(appOrHttpServer);
  }

  async connectToRedis(redisUrl: string): Promise<boolean> {
    try {
      this.pubClient = createClient({
        url: redisUrl,
        socket: {
          connectTimeout: 1000,
          reconnectStrategy: false,
        },
      });
      this.subClient = this.pubClient.duplicate();

      this.pubClient.on("error", (err) => {
        this.redisLogger.error(`Redis PubClient Error: ${err.message}`);
      });
      this.subClient.on("error", (err) => {
        this.redisLogger.error(`Redis SubClient Error: ${err.message}`);
      });

      await Promise.all([this.pubClient.connect(), this.subClient.connect()]);
      this.adapterConstructor = createAdapter(this.pubClient, this.subClient);
      this.redisLogger.log(
        `Distributed Redis Socket.IO adapter connected to ${redisUrl}`,
      );
      return true;
    } catch (err: any) {
      this.redisLogger.warn(
        `Failed to connect to Redis (${redisUrl}): ${err.message}. Gracefully falling back to default in-memory Socket.IO adapter.`,
      );
      try {
        if (this.pubClient) {
          await this.pubClient.disconnect().catch(() => {});
        }
        if (this.subClient) {
          await this.subClient.disconnect().catch(() => {});
        }
      } catch {
        // ignore
      }
      this.pubClient = null;
      this.subClient = null;
      this.adapterConstructor = null;
      return false;
    }
  }

  createIOServer(port: number, options?: ServerOptions): any {
    const server = super.createIOServer(port, options);
    if (this.adapterConstructor) {
      server.adapter(this.adapterConstructor);
    }
    return server;
  }

  async close(): Promise<void> {
    try {
      if (this.pubClient?.isOpen) await this.pubClient.quit();
      if (this.subClient?.isOpen) await this.subClient.quit();
    } catch (err: any) {
      this.redisLogger.warn(`Error closing Redis connections: ${err.message}`);
    }
  }
}
