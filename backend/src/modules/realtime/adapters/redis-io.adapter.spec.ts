import { RedisIoAdapter } from "./redis-io.adapter";

describe("RedisIoAdapter", () => {
  let adapter: RedisIoAdapter;

  beforeEach(() => {
    adapter = new RedisIoAdapter({} as any);
  });

  afterEach(async () => {
    await adapter.close();
  });

  it("should gracefully handle unavailable Redis without throwing and return false", async () => {
    // Attempting to connect to an unreachable redis port
    const connected = await adapter.connectToRedis("redis://127.0.0.1:65530");
    expect(connected).toBe(false);
  });

  it("should create IO server using super when adapter is not connected", () => {
    const mockServer: any = {
      adapter: jest.fn(),
    };
    jest
      .spyOn(Object.getPrototypeOf(RedisIoAdapter.prototype), "createIOServer")
      .mockReturnValue(mockServer);

    const server = adapter.createIOServer(3000);
    expect(server).toBe(mockServer);
    // Since adapterConstructor is null, server.adapter should not be called
    expect(mockServer.adapter).not.toHaveBeenCalled();
  });
});
