const test = require('node:test');
const assert = require('node:assert');
const { HealthScoreEngine } = require('../backend/engine/healthScoreEngine');

test('HealthScoreEngine - device and fleet composite health scoring', async (t) => {
  await t.test('returns 100 OPTIMAL when no penalties exist', () => {
    const engine = new HealthScoreEngine();
    const res = engine.computeDeviceHealth('turbofan_alpha');
    assert.strictEqual(res.healthScore, 100);
    assert.strictEqual(res.grade, 'OPTIMAL');
  });

  await t.test('deducts critical, warning, and stuck-sensor penalties accurately and recovers cleanly', () => {
    const engine = new HealthScoreEngine();
    engine.recordAlertPenalty('turbofan_alpha', 'CRITICAL'); // -30
    engine.recordAlertPenalty('turbofan_alpha', 'WARNING');  // -10
    engine.setStuckSensorFault('turbofan_alpha', true);      // -25 -> 35 CRITICAL

    const degraded = engine.computeDeviceHealth('turbofan_alpha');
    assert.strictEqual(degraded.healthScore, 35);
    assert.strictEqual(degraded.grade, 'CRITICAL');

    engine.recordRecovery('turbofan_alpha');
    const recovered = engine.computeDeviceHealth('turbofan_alpha');
    assert.strictEqual(recovered.healthScore, 100);
    assert.strictEqual(recovered.grade, 'OPTIMAL');
  });

  await t.test('aggregates fleet health with circuit breaker and SLO status weights', () => {
    const engine = new HealthScoreEngine();
    engine.recordAlertPenalty('inverter_beta', 'WARNING'); // 90
    // Average across inverter_beta (90) and cold_storage_gamma (100) = 95
    // Circuit breaker OPEN => -25 => 70 DEGRADED
    const fleet = engine.computeFleetHealth({
      deviceIds: ['inverter_beta', 'cold_storage_gamma'],
      circuitBreakerState: 'OPEN',
      sloStatus: 'HEALTHY'
    });
    assert.strictEqual(fleet.fleetHealthScore, 70);
    assert.strictEqual(fleet.fleetGrade, 'DEGRADED');
  });
});
