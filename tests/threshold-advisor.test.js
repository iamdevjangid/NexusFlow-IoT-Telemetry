const test = require('node:test');
const assert = require('node:assert');
const { ThresholdAdvisor } = require('../backend/engine/thresholdAdvisor');

test('ThresholdAdvisor - baseline profiling and AST threshold calibration', async (t) => {
  await t.test('reports LEARNING before reaching minimum sample threshold', () => {
    const advisor = new ThresholdAdvisor({ minSamples: 8 });
    for (let i = 0; i < 5; i++) {
      advisor.recordSample('turbofan_alpha', 'vibration_rms', 4.0 + i * 0.1);
    }

    const res = advisor.recommendThresholds('turbofan_alpha', 'vibration_rms');
    assert.strictEqual(res.status, 'LEARNING');
    assert.strictEqual(res.samplesCollected, 5);
    assert.strictEqual(res.recommendation, null);
  });

  await t.test('computes calibrated WARNING, CRITICAL, and hysteresis bands once ready', () => {
    const advisor = new ThresholdAdvisor({ minSamples: 10 });
    const samples = [4.0, 4.2, 3.8, 4.1, 3.9, 4.3, 3.7, 4.0, 4.2, 3.8];
    for (const v of samples) {
      advisor.recordSample('turbofan_alpha', 'vibration_rms', v);
    }

    const res = advisor.recommendThresholds('turbofan_alpha', 'vibration_rms');
    assert.strictEqual(res.status, 'READY');
    assert.strictEqual(res.baseline.mean, 4.0);
    assert.ok(res.recommendation.upperWarning > 4.0);
    assert.ok(res.recommendation.upperCritical > res.recommendation.upperWarning);
    assert.ok(res.recommendation.hysteresisDeadband > 0);
  });

  await t.test('lists all tracked channel recommendations', () => {
    const advisor = new ThresholdAdvisor({ minSamples: 3 });
    [50.0, 50.1, 49.9].forEach((v) => advisor.recordSample('inverter_beta', 'grid_frequency', v));
    [22.0, 23.0, 24.0].forEach((v) => advisor.recordSample('edge_gateway_host_pc', 'host_cpu_utilization', v));

    const all = advisor.getAllRecommendations();
    assert.strictEqual(all.length, 2);
    assert.ok(all.every((r) => r.status === 'READY'));
  });
});
