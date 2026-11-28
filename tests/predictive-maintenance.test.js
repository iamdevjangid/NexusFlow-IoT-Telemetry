const test = require('node:test');
const assert = require('node:assert');
const { PredictiveMaintenanceEngine } = require('../backend/engine/predictiveMaintenance');

test('PredictiveMaintenanceEngine - degradation modeling and RUL forecasting', async (t) => {
  const engine = new PredictiveMaintenanceEngine({ historyLimit: 50 });

  engine.registerModel('turbofan_alpha', 'vibration_rms', {
    criticalThreshold: 20.0,
    warningThreshold: 15.0,
    direction: 'ASCENDING',
    minSamples: 5
  });

  await t.test('reports INSUFFICIENT_DATA before minSamples threshold', () => {
    engine.recordSample('turbofan_alpha', 'vibration_rms', 4.0, 1000);
    engine.recordSample('turbofan_alpha', 'vibration_rms', 4.5, 2000);
    const pred = engine.predictRUL('turbofan_alpha', 'vibration_rms');
    assert.strictEqual(pred.status, 'INSUFFICIENT_DATA');
  });

  await t.test('accurately calculates positive drift velocity and projects RUL', () => {
    engine.clear();
    // 0.1 mm/s increase per second: 5.0 at t=3s, 5.1 at t=4s, 5.2 at t=5s, 5.3 at t=6s, 5.4 at t=7s
    engine.recordSample('turbofan_alpha', 'vibration_rms', 5.0, 3000);
    engine.recordSample('turbofan_alpha', 'vibration_rms', 5.1, 4000);
    engine.recordSample('turbofan_alpha', 'vibration_rms', 5.2, 5000);
    engine.recordSample('turbofan_alpha', 'vibration_rms', 5.3, 6000);
    engine.recordSample('turbofan_alpha', 'vibration_rms', 5.4, 7000);

    const slope = engine.calculateDriftVelocity('turbofan_alpha', 'vibration_rms');
    assert.ok(Math.abs(slope - 0.1) < 0.01, `Slope ${slope} matches expected 0.1 mm/s`);

    const pred = engine.predictRUL('turbofan_alpha', 'vibration_rms');
    assert.ok(pred.rulHours > 0, 'RUL hours is positive');
    assert.ok(pred.confidence > 0.5, 'Confidence score calculated');
  });

  await t.test('flags CRITICAL when estimated RUL is under 24 hours', () => {
    // Current value 19.8, threshold 20.0, rapid growth of 0.05 / sec -> failure in 4 seconds (< 24h)
    const fastEngine = new PredictiveMaintenanceEngine();
    fastEngine.registerModel('motor_rapid', 'vibration', {
      criticalThreshold: 20.0,
      direction: 'ASCENDING',
      minSamples: 3
    });
    fastEngine.recordSample('motor_rapid', 'vibration', 19.0, 1000);
    fastEngine.recordSample('motor_rapid', 'vibration', 19.5, 2000);
    fastEngine.recordSample('motor_rapid', 'vibration', 19.8, 3000);

    const pred = fastEngine.predictRUL('motor_rapid', 'vibration');
    assert.strictEqual(pred.status, 'CRITICAL');
    assert.ok(pred.rulHours < 24.0);
  });

  await t.test('reports 9999h NORMAL for stable zero-drift operation', () => {
    const stableEngine = new PredictiveMaintenanceEngine();
    stableEngine.registerModel('stable_fan', 'temp', {
      criticalThreshold: 100.0,
      direction: 'ASCENDING',
      minSamples: 3
    });
    stableEngine.recordSample('stable_fan', 'temp', 45.0, 1000);
    stableEngine.recordSample('stable_fan', 'temp', 44.9, 2000);
    stableEngine.recordSample('stable_fan', 'temp', 44.8, 3000);

    const pred = stableEngine.predictRUL('stable_fan', 'temp');
    assert.strictEqual(pred.status, 'NORMAL');
    assert.strictEqual(pred.rulHours, 9999.0);
  });
});
