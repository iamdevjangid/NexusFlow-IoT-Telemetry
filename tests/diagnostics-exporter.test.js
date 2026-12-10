const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');

process.env.NODE_ENV = 'test';
const { app } = require('../backend/server');
const { DiagnosticsExporter } = require('../backend/engine/diagnosticsExporter');

test('DiagnosticsExporter - unified system diagnostics bundle', async (t) => {
  await t.test('GET /api/system/diagnostics-bundle returns complete compliance and health snapshot', async () => {
    const srv = http.createServer(app);
    await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
    const { port } = srv.address();

    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/system/diagnostics-bundle`);
      assert.strictEqual(res.status, 200);
      const bundle = await res.json();

      assert.strictEqual(bundle.schemaVersion, '1.0.0');
      assert.strictEqual(bundle.referenceNo, 'ITS/WEB/1793');
      assert.ok(bundle.pipeline && Array.isArray(bundle.pipeline.rules));
      assert.ok(bundle.resilience && bundle.resilience.circuitBreaker);
      assert.ok(bundle.sla && typeof bundle.sla.availabilityPct === 'number');
      assert.strictEqual(bundle.auditIntegrity.valid, true);
      assert.ok(bundle.fleetHealth && typeof bundle.fleetHealth.fleetHealthScore === 'number');
      assert.ok(Array.isArray(bundle.thresholdRecommendations));
    } finally {
      await new Promise((resolve) => srv.close(resolve));
    }
  });

  await t.test('buildBundle validates required module contract structure', () => {
    assert.strictEqual(typeof DiagnosticsExporter.buildBundle, 'function');
  });
});
