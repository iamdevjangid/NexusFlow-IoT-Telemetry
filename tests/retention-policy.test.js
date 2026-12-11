const test = require('node:test');
const assert = require('node:assert');
const { RetentionPolicyManager } = require('../backend/engine/retentionPolicyManager');

test('RetentionPolicyManager - TTL sweeps and archival rollup compaction', async (t) => {
  await t.test('retains fresh samples and compacts expired samples into bucketed rollups', () => {
    const manager = new RetentionPolicyManager({ defaultHotTtlMs: 60000 });
    manager.setPolicy('vibration_rms', { hotTtlMs: 10000, rollupBucketMs: 5000, archiveExpired: true });

    const now = 100000;
    const samples = [
      // Expired bucket (timestamp 80000..84999 -> bucket 80000)
      { deviceId: 'turbofan_alpha', metric: 'vibration_rms', value: 4.0, timestamp: 81000 },
      { deviceId: 'turbofan_alpha', metric: 'vibration_rms', value: 6.0, timestamp: 83000 },
      // Fresh sample within 10s TTL (95000..100000)
      { deviceId: 'turbofan_alpha', metric: 'vibration_rms', value: 5.2, timestamp: 96000 }
    ];

    const result = manager.applySweep(samples, now);
    assert.strictEqual(result.retainedCount, 1);
    assert.strictEqual(result.purgedRawCount, 2);
    assert.strictEqual(result.rollupsCreated, 1);
    assert.strictEqual(result.rollups[0].min, 4.0);
    assert.strictEqual(result.rollups[0].max, 6.0);
    assert.strictEqual(result.rollups[0].avg, 5.0);
    assert.strictEqual(result.rollups[0].count, 2);
  });

  await t.test('supports non-archival pure purge policies and validates TTL parameters', () => {
    const manager = new RetentionPolicyManager();
    manager.setPolicy('debug_metric', { hotTtlMs: 5000, archiveExpired: false });

    const res = manager.applySweep(
      [{ deviceId: 'd1', metric: 'debug_metric', value: 1, timestamp: 1000 }],
      20000
    );
    assert.strictEqual(res.retainedCount, 0);
    assert.strictEqual(res.purgedRawCount, 1);
    assert.strictEqual(res.rollupsCreated, 0);

    assert.throws(() => manager.setPolicy('bad', { hotTtlMs: -5 }), Error);
  });
});
