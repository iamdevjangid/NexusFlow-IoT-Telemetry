const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');

process.env.NODE_ENV = 'test';
const { app } = require('../backend/server');

test('GET /api/system/report returns consolidated engine readiness report', async () => {
  const srv = http.createServer(app);
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/system/report`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();

    assert.strictEqual(body.service, 'NexusFlow IoT Telemetry & Rule Engine');
    assert.strictEqual(body.referenceNo, 'ITS/WEB/1793');
    assert.ok(body.pipelineStats);
    assert.ok(body.resilience && body.resilience.circuitBreaker);
    assert.ok(body.calibration);
    assert.strictEqual(typeof body.registeredRulesCount, 'number');
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }
});
