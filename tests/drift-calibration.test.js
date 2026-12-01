const test = require('node:test');
const assert = require('node:assert');
const { DriftCalibrationEngine } = require('../backend/engine/driftCalibrationEngine');

test('DriftCalibrationEngine - affine calibration and stuck-sensor fault detection', async (t) => {
  await t.test('applies gain and offset calibration accurately', () => {
    const engine = new DriftCalibrationEngine();
    engine.setCalibrationProfile('turbofan_alpha', 'exhaust_temp', { gain: 1.05, offset: -12.5 });

    const res = engine.processReading('turbofan_alpha', 'exhaust_temp', 600, 1000);
    // 600 * 1.05 - 12.5 = 630 - 12.5 = 617.5
    assert.strictEqual(res.calibratedValue, 617.5);
    assert.strictEqual(res.stuckFault, false);
  });

  await t.test('detects frozen/stuck-at hardware transducer faults', () => {
    const engine = new DriftCalibrationEngine({ stuckThresholdCount: 4 });
    for (let i = 0; i < 3; i++) {
      const r = engine.processReading('cold_storage_gamma', 'storage_temp', -18.4, 1000 + i * 1000);
      assert.strictEqual(r.stuckFault, false);
    }
    const fourth = engine.processReading('cold_storage_gamma', 'storage_temp', -18.4, 4000);
    assert.strictEqual(fourth.stuckFault, true);

    const summary = engine.getStatusSummary();
    assert.strictEqual(summary.stuckSensorsCount, 1);
    assert.strictEqual(summary.stuckSensors[0].deviceId, 'cold_storage_gamma');

    // Changing value clears stuck state
    const recovered = engine.processReading('cold_storage_gamma', 'storage_temp', -18.2, 5000);
    assert.strictEqual(recovered.stuckFault, false);
  });

  await t.test('rejects invalid calibration parameters or NaN telemetry', () => {
    const engine = new DriftCalibrationEngine();
    assert.throws(() => engine.setCalibrationProfile('dev1', 'm1', { gain: 'bad' }), TypeError);
    assert.throws(() => engine.processReading('dev1', 'm1', 'not_a_number'), TypeError);
  });
});
