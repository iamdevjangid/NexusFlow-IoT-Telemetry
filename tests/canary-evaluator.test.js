const test = require('node:test');
const assert = require('node:assert');
const { CanaryEvaluator } = require('../backend/engine/canaryEvaluator');

test('CanaryEvaluator - shadow rule evaluation without production impact', async (t) => {
  await t.test('evaluates shadow thresholds, tracks hit rate, and supports removal', () => {
    const canary = new CanaryEvaluator();
    canary.registerCanary({ id: 'canary_vib_early', metric: 'vibration_rms', operator: '>=', threshold: 10.0 });

    assert.deepStrictEqual(canary.evaluateShadow('vibration_rms', 4.5, 1000), []);
    assert.deepStrictEqual(canary.evaluateShadow('vibration_rms', 12.0, 2000), ['canary_vib_early']);
    assert.deepStrictEqual(canary.evaluateShadow('exhaust_temp', 900.0, 3000), []);

    const summary = canary.getSummary();
    assert.strictEqual(summary[0].evaluations, 2);
    assert.strictEqual(summary[0].hits, 1);
    assert.strictEqual(summary[0].hitRatePct, 50);

    assert.strictEqual(canary.removeCanary('canary_vib_early'), true);
    assert.strictEqual(canary.getSummary().length, 0);
  });

  await t.test('validates canary operator and numeric threshold', () => {
    const canary = new CanaryEvaluator();
    assert.throws(() => canary.registerCanary({ id: 'c1', metric: 'm1', operator: '~=', threshold: 5 }), Error);
    assert.throws(() => canary.registerCanary({ id: 'c2', metric: 'm1', threshold: 'NaN' }), Error);
  });
});
