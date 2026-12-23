const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");

test("health endpoint returns HTTP 200 and healthy status", async () => {
  const port = 3100 + Math.floor(Math.random() * 1000);
  const child = spawn(process.execPath, ["server.js"], {
    cwd: __dirname + "/..",
    env: { ...process.env, PORT: String(port) },
    stdio: "ignore",
  });

  try {
    let response;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      try {
        response = await fetch(`http://127.0.0.1:${port}/health`);
        break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }

    assert.ok(response, "server should start and accept connections");
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.status, "ok");
    assert.equal(body.service, "devops-demo");
  } finally {
    child.kill("SIGTERM");
  }
});
