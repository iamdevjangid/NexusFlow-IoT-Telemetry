const test = require('node:test');
const assert = require('node:assert');
const { RateSlopeDetector } = require('../backend/engine/rateSlopeDetector');

test('RateSlopeDetector - derivative dV/dt and shock ramp detection', async (t) => {
  await t.test('computes slope and flags sudden positive/negative spikes above limit', () => {
    const detector = new RateSlopeDetector();
    detector.setSlopeLimit('exhaust_temp', 25.0); // max 25 deg C/sec

    // Slow nominal drift: +2 deg C in 1 sec -> no spike
    detector.evaluate('turbofan_alpha', 'exhaust_temp', 620, 1000);
    const nom = detector.evaluate('turbofan_alpha', 'exhaust_temp', 622, 2000);
    assert.strictEqual(nom.slopePerSec, 2);
    assert.strictEqual(nom.spikeDetected, false);

    // Sudden thermal shock: +100 deg C in 2 sec -> 50 deg C/sec > 25 limit
    const spike = detector.evaluate('turbofan_alpha', 'exhaust_temp', 722, 4000);
    assert.strictEqual(spike.slopePerSec, 50);
    assert.strictEqual(spike.spikeDetected, true);

    const alerts = detector.getSlopeAlerts();
    assert.strictEqual(alerts.length, 1);
    assert.strictEqual(alerts[0].direction, 'RAPID_RISE');
  });

  await t.test('handles zero delta timestamps and invalid limits safely', () => {
    const detector = new RateSlopeDetector();
    detector.evaluate('dev1', 'pressure', 50, 1000);
    const sameTs = detector.evaluate('dev1', 'pressure', 80, 1000);
    assert.strictEqual(sameTs.spikeDetected, false);

    assert.throws(() => detector.setSlopeLimit('pressure', -5), Error);
  });
});
