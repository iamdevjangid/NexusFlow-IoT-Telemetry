const test = require('node:test');
const assert = require('node:assert');
const { SnapshotCheckpointer } = require('../backend/engine/snapshotCheckpointer');
const { TelemetryPipeline } = require('../backend/engine/telemetryPipeline');

test('SnapshotCheckpointer - deterministic state snapshots and checksum verification', async (t) => {
  await t.test('captures checkpoint, verifies SHA-256 checksum, and detects tampering', async () => {
    const pipeline = new TelemetryPipeline();
    pipeline.registerRule({
      id: 'chk_rule',
      condition: { metric: 'vibration_rms', operator: '>', threshold: 20 }
    });
    await pipeline.ingest({ deviceId: 'turbofan_alpha', metric: 'vibration_rms', value: 4.5, timestamp: 1000 });

    const checkpointer = new SnapshotCheckpointer({ maxSnapshots: 5 });
    const meta = checkpointer.createCheckpoint({ pipeline, label: 'pre_maintenance' });
    assert.ok(meta.checkpointId.startsWith('CHK-'));
    assert.strictEqual(meta.devicesCount, 1);
    assert.strictEqual(meta.rulesCount, 1);

    const verified = checkpointer.verifyCheckpoint(meta.checkpointId);
    assert.strictEqual(verified.valid, true);

    // Tamper with stored checkpoint state
    checkpointer.checkpoints[0].state.stats.totalIngested = 999999;
    const tampered = checkpointer.verifyCheckpoint(meta.checkpointId);
    assert.strictEqual(tampered.valid, false);
    assert.strictEqual(tampered.reason, 'CHECKSUM_MISMATCH');
  });

  await t.test('handles missing checkpoint IDs and missing pipeline gracefully', () => {
    const checkpointer = new SnapshotCheckpointer();
    assert.strictEqual(checkpointer.verifyCheckpoint('NOPE').reason, 'CHECKPOINT_NOT_FOUND');
    assert.throws(() => checkpointer.createCheckpoint({}), Error);
  });
});
