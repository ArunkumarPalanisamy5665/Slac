/**
 * SLAC Local Postman Collection Automated Test Runner
 *
 * Sequentially executes all requests in SLAC_Local_API.postman_collection.json,
 * maintains postman environment state (tokens, IDs, etc.), evaluates test assertions,
 * and prints an exhaustive execution summary.
 */

const fs = require("fs");
const path = require("path");

const colPath = path.join(__dirname, "SLAC_Local_API.postman_collection.json");
const envPath = path.join(__dirname, "SLAC_Local_Environment.postman_environment.json");

const collection = JSON.parse(fs.readFileSync(colPath, "utf8"));
const envJson = JSON.parse(fs.readFileSync(envPath, "utf8"));

const environment = {};
envJson.values.forEach((v) => {
  environment[v.key] = v.value;
});

// Provide fresh unique emails for clean execution
const runId = Date.now();
environment.userEmailA = `alice.runner.${runId}@slac.test`;
environment.userEmailB = `bob.runner.${runId}@slac.test`;

function substitute(str) {
  if (typeof str !== "string") return str;
  return str.replace(/\{\{([$a-zA-Z0-9_]+)\}\}/g, (match, key) => {
    if (key === "$timestamp") return String(Date.now());
    if (key === "$randomUUID") return require("crypto").randomUUID();
    return environment[key] !== undefined ? environment[key] : match;
  });
}

function deepSubstitute(obj) {
  if (!obj) return obj;
  if (typeof obj === "string") return substitute(obj);
  if (Array.isArray(obj)) return obj.map(deepSubstitute);
  if (typeof obj === "object") {
    const res = {};
    for (const [k, v] of Object.entries(obj)) {
      res[k] = deepSubstitute(v);
    }
    return res;
  }
  return obj;
}

// Postman sandbox mock
function createSandbox(responseCode, responseBody) {
  let jsonData = null;
  try {
    jsonData = JSON.parse(responseBody);
  } catch (e) {}

  const assertions = [];
  const pm = {
    response: {
      code: responseCode,
      json: () => jsonData,
      to: {
        have: {
          status: (expected) => {
            const passed = responseCode === expected;
            assertions.push({ name: `Status is ${expected}`, passed });
          }
        }
      }
    },
    test: (name, fn) => {
      try {
        fn();
        assertions.push({ name, passed: true });
      } catch (err) {
        assertions.push({ name, passed: false, error: err.message });
      }
    },
    expect: (val) => {
      return {
        to: {
          be: {
            true: val === true,
            false: val === false,
            oneOf: (arr) => {
              if (!arr.includes(val)) throw new Error(`Expected ${val} to be one of ${JSON.stringify(arr)}`);
            },
            at: {
              least: (min) => {
                if (val < min) throw new Error(`Expected ${val} to be at least ${min}`);
              }
            }
          },
          have: {
            status: (code) => {
              if (responseCode !== code) throw new Error(`Expected status ${code} but got ${responseCode}`);
            },
            property: (prop) => {
              if (!val || !(prop in val)) throw new Error(`Expected property "${prop}" in object`);
            }
          },
          eql: (expected) => {
            if (val !== expected) throw new Error(`Expected "${val}" to equal "${expected}"`);
          },
          include: (substring) => {
            if (!String(val).includes(substring)) throw new Error(`Expected "${val}" to include "${substring}"`);
          }
        }
      };
    },
    environment: {
      get: (key) => environment[key],
      set: (key, val) => {
        environment[key] = val;
      }
    },
    variables: {
      get: (key) => environment[key],
      set: (key, val) => {
        environment[key] = val;
      }
    }
  };

  return { pm, assertions };
}

async function run() {
  console.log("\n=======================================================");
  console.log("SLAC POSTMAN COLLECTION LOCAL EXECUTION TEST");
  console.log(`Target: ${environment.baseUrl}`);
  console.log(`User A: ${environment.userEmailA}`);
  console.log(`User B: ${environment.userEmailB}`);
  console.log("=======================================================\n");

  let totalRequests = 0;
  let passedRequests = 0;
  let failedRequests = 0;
  const failureDetails = [];

  for (const folder of collection.item) {
    console.log(`\n📂 [Folder] ${folder.name}`);

    for (const item of folder.item) {
      totalRequests++;
      const reqName = item.name;
      // Execute prerequest script if present
      const preEvent = item.event?.find((e) => e.listen === "prerequest");
      if (preEvent?.script?.exec) {
        const preScript = preEvent.script.exec.join("\n");
        const { pm } = createSandbox(200, "{}");
        try {
          const runPre = new Function("pm", preScript);
          runPre(pm);
        } catch (e) {}
      }

      const method = item.request.method;
      let rawUrl = item.request.url.raw || "";
      rawUrl = substitute(rawUrl);

      // Handle raw uploadUrl if empty host
      if (!rawUrl && environment.uploadUrl) {
        rawUrl = environment.uploadUrl;
      }

      // Headers
      const headers = {};
      if (item.request.header) {
        item.request.header.forEach((h) => {
          headers[h.key] = substitute(h.value);
        });
      }

      // Body
      let bodyData = null;
      if (item.request.body && item.request.body.raw) {
        bodyData = substitute(item.request.body.raw);
      }

      try {
        const fetchOptions = {
          method,
          headers
        };
        if (bodyData && method !== "GET" && method !== "HEAD") {
          fetchOptions.body = bodyData;
        }

        const res = await fetch(rawUrl, fetchOptions);
        const text = await res.text();

        // Run assertions
        const testEvent = item.event?.find((e) => e.listen === "test");
        const testScript = testEvent?.script?.exec?.join("\n");
        let itemPassed = true;
        let testErrors = [];

        if (testScript) {
          const { pm, assertions } = createSandbox(res.status, text);
          try {
            const runScript = new Function("pm", testScript);
            runScript(pm);
          } catch (scriptErr) {
            itemPassed = false;
            testErrors.push(scriptErr.message);
          }

          assertions.forEach((a) => {
            if (!a.passed) {
              itemPassed = false;
              testErrors.push(a.error || a.name);
            }
          });
        }

        if (itemPassed) {
          passedRequests++;
          console.log(`  ✓ [${res.status}] ${method} ${reqName}`);
        } else {
          failedRequests++;
          console.log(`  ❌ [${res.status}] ${method} ${reqName}`);
          console.log(`     Error: ${testErrors.join("; ")}`);
          failureDetails.push({ name: reqName, status: res.status, errors: testErrors });
        }
      } catch (reqErr) {
        failedRequests++;
        console.log(`  ❌ [ERR] ${method} ${reqName} -> ${reqErr.message}`);
        failureDetails.push({ name: reqName, status: "ERR", errors: [reqErr.message] });
      }
    }
  }

  console.log("\n=======================================================");
  console.log(`TOTAL REQUESTS: ${totalRequests}`);
  console.log(`PASSED:         ${passedRequests}`);
  console.log(`FAILED:         ${failedRequests}`);
  console.log("=======================================================\n");

  if (failureDetails.length > 0) {
    console.log("Failed Requests Summary:");
    failureDetails.forEach((f) => console.log(` - ${f.name} (Status: ${f.status}): ${f.errors.join(", ")}`));
    process.exit(1);
  } else {
    console.log("ALL POSTMAN REQUESTS AND ASSERTIONS EXECUTED AND PASSED 100%!");
    process.exit(0);
  }
}

run();
