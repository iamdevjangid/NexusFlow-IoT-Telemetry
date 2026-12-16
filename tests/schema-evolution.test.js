const test = require('node:test');
const assert = require('node:assert');
const { SchemaEvolutionRegistry } = require('../backend/engine/schemaEvolutionRegistry');

test('SchemaEvolutionRegistry - versioned schema contracts and compatibility checks', async (t) => {
  await t.test('registers versioned schemas, validates physical bounds, and enforces backward compatibility', () => {
    const registry = new SchemaEvolutionRegistry();
    const v1 = registry.registerSchema({
      metric: 'vibration_rms',
      unit: 'mm/s',
      minVal: 0,
      maxVal: 50
    });
    assert.strictEqual(v1.version, 1);

    assert.strictEqual(
      registry.validatePayload({ deviceId: 'turbofan_alpha', metric: 'vibration_rms', value: 14.5 }).valid,
      true
    );

    const bad = registry.validatePayload({ deviceId: 'turbofan_alpha', metric: 'vibration_rms', value: -2.0 });
    assert.strictEqual(bad.valid, false);
    assert.strictEqual(bad.reason, 'OUT_OF_PHYSICAL_BOUNDS');

    // Widening physical bounds is backward compatible (v2)
    const v2 = registry.registerSchema({
      metric: 'vibration_rms',
      unit: 'mm/s',
      minVal: 0,
      maxVal: 75,
      compatibility: 'BACKWARD'
    });
    assert.strictEqual(v2.version, 2);

    // Narrowing range under BACKWARD compatibility must be rejected
    assert.throws(
      () =>
        registry.registerSchema({
          metric: 'vibration_rms',
          minVal: 5,
          maxVal: 75,
          compatibility: 'BACKWARD'
        }),
      Error
    );
  });

  await t.test('blocks adding new required fields in backward-compatible migrations', () => {
    const registry = new SchemaEvolutionRegistry();
    registry.registerSchema({ metric: 'storage_temp', minVal: -80, maxVal: 40 });
    assert.throws(
      () =>
        registry.registerSchema({
          metric: 'storage_temp',
          minVal: -80,
          maxVal: 40,
          requiredFields: ['deviceId', 'metric', 'value', 'firmwareVersion'],
          compatibility: 'BACKWARD'
        }),
      Error
    );
  });
});
