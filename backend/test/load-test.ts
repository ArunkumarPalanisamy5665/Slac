import http from "http";

interface MetricResult {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  totalDurationMs: number;
  avgLatencyMs: number;
  minLatencyMs: number;
  maxLatencyMs: number;
  reqPerSec: number;
}

async function runLoadTest(
  targetUrl: string,
  totalRequests = 200,
  concurrency = 20,
): Promise<MetricResult> {
  console.log(`Starting load test against: ${targetUrl}`);
  console.log(`Total Requests: ${totalRequests}, Concurrency: ${concurrency}`);

  const latencies: number[] = [];
  let successful = 0;
  let failed = 0;
  let completed = 0;

  const url = new URL(targetUrl);
  const startTime = Date.now();

  function makeRequest(): Promise<void> {
    return new Promise((resolve) => {
      const reqStart = Date.now();
      const req = http.request(
        {
          hostname: url.hostname,
          port: url.port,
          path: url.pathname + url.search,
          method: "GET",
          headers: {
            "x-request-id": `load-test-${Date.now()}-${Math.random()}`,
          },
        },
        (res) => {
          let data = "";
          res.on("data", (chunk) => (data += chunk));
          res.on("end", () => {
            const reqDuration = Date.now() - reqStart;
            latencies.push(reqDuration);
            if (res.statusCode && res.statusCode < 400) {
              successful++;
            } else {
              failed++;
            }
            completed++;
            resolve();
          });
        },
      );

      req.on("error", (err) => {
        const reqDuration = Date.now() - reqStart;
        latencies.push(reqDuration);
        failed++;
        completed++;
        resolve();
      });

      req.end();
    });
  }

  // Run in concurrent chunks
  const workers: Promise<void>[] = [];
  let dispatched = 0;

  async function worker() {
    while (dispatched < totalRequests) {
      dispatched++;
      await makeRequest();
    }
  }

  for (let i = 0; i < concurrency; i++) {
    workers.push(worker());
  }

  await Promise.all(workers);

  const totalDurationMs = Date.now() - startTime;
  const avgLatencyMs =
    latencies.reduce((sum, val) => sum + val, 0) / (latencies.length || 1);
  const minLatencyMs = Math.min(...latencies);
  const maxLatencyMs = Math.max(...latencies);
  const reqPerSec =
    Math.round((totalRequests / (totalDurationMs / 1000)) * 100) / 100;

  const result: MetricResult = {
    totalRequests,
    successfulRequests: successful,
    failedRequests: failed,
    totalDurationMs,
    avgLatencyMs: Math.round(avgLatencyMs * 100) / 100,
    minLatencyMs,
    maxLatencyMs,
    reqPerSec,
  };

  return result;
}

// Execute standalone when run directly
if (require.main === module) {
  const target =
    process.env.LOAD_TEST_URL || "http://localhost:3000/api/v1/health";
  runLoadTest(target, 200, 20)
    .then((result) => {
      console.log("\n--- LOAD TEST RESULTS ---");
      console.log(`Total Requests:      ${result.totalRequests}`);
      console.log(`Successful:          ${result.successfulRequests}`);
      console.log(`Failed:              ${result.failedRequests}`);
      console.log(`Throughput:          ${result.reqPerSec} req/sec`);
      console.log(`Average Latency:     ${result.avgLatencyMs} ms`);
      console.log(`Min Latency:         ${result.minLatencyMs} ms`);
      console.log(`Max Latency:         ${result.maxLatencyMs} ms`);
      console.log(`Total Duration:      ${result.totalDurationMs} ms`);
      console.log("-------------------------\n");
      process.exit(result.failedRequests === 0 ? 0 : 1);
    })
    .catch((err) => {
      console.error("Load test runner failed:", err);
      process.exit(1);
    });
}

export { runLoadTest };
