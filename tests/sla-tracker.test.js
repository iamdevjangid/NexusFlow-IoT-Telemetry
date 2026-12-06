const test = require('node:test');
const assert = require('node:assert');
const { SlaTracker } = require('../backend/engine/slaTracker');

test('SlaTracker - latency percentiles and SLO error-budget calculation', async (t) => {
  await t.test('computes accurate p50, p95, p99 percentiles and healthy status', () => {
    const tracker = new SlaTracker({ targetSloAvailability: 0.99, latencyThresholdMs: 25.0 });
    for (let i = 1; i <= 100; i++) {
      tracker.recordLatency(i * 0.2, true); // 0.2ms .. 20.0ms
    }

    const report = tracker.getSlaReport();
    assert.strictEqual(report.totalRequests, 100);
    assert.strictEqual(report.availabilityPct, 100);
    assert.strictEqual(report.latencyMs.p50, 10.0);
    assert.strictEqual(report.latencyMs.p95, 19.0);
    assert.strictEqual(report.latencyMs.p99, 19.8);
    assert.strictEqual(report.sloStatus, 'HEALTHY');
  });

  await t.test('flags AT_RISK when error budget or latency threshold is breached', () => {
    const tracker = new SlaTracker({ targetSloAvailability: 0.99, latencyThresholdMs: 10.0 });
    for (let i = 0; i < 95; i++) tracker.recordLatency(2.0, true);
    for (let i = 0; i < 5; i++) tracker.recordLatency(45.0, false);

    const report = tracker.getSlaReport();
    assert.strictEqual(report.availabilityPct, 95);
    assert.strictEqual(report.errorBudgetConsumedPct, 100);
    assert.strictEqual(report.sloStatus, 'AT_RISK');
  });

  await t.test('rejects negative or NaN latency measurements', () => {
    const tracker = new SlaTracker();
    assert.throws(() => tracker.recordLatency(-1), TypeError);
    assert.throws(() => tracker.recordLatency('fast'), TypeError);
  });
});
