/**
 * NexusFlow Pipeline State Checkpointer & SHA-256 Snapshot Verifier
 *
 * Captures deterministic point-in-time state checkpoints (active AST rules,
 * device registry snapshot, pipeline counters) sealed with SHA-256 checksums
 * for tamper verification and warm-restart readiness.
 */

const crypto = require('crypto');

class SnapshotCheckpointer {
  constructor(options = {}) {
    this.maxSnapshots = options.maxSnapshots || 50;
    this.checkpoints = [];
  }

  _computeChecksum(payloadObj) {
    return crypto.createHash('sha256').update(JSON.stringify(payloadObj)).digest('hex');
  }

  createCheckpoint({ pipeline, label = 'manual' }) {
    if (!pipeline) {
      throw new Error('pipeline instance is required to create a checkpoint');
    }

    const timestamp = Date.now();
    const state = {
      stats: pipeline.getStats(),
      devices: pipeline.getDevices(),
      rules: pipeline.getRules()
    };

    const checkpointId = `CHK-${timestamp}-${this.checkpoints.length + 1}`;
    const checksum = this._computeChecksum(state);

    const record = {
      checkpointId,
      label,
      createdAt: timestamp,
      checksum,
      state
    };

    this.checkpoints.push(record);
    if (this.checkpoints.length > this.maxSnapshots) {
      this.checkpoints.shift();
    }

    return {
      checkpointId,
      label,
      createdAt: timestamp,
      checksum,
      devicesCount: state.devices.length,
      rulesCount: state.rules.length
    };
  }

  verifyCheckpoint(checkpointId) {
    const record = this.checkpoints.find((c) => c.checkpointId === checkpointId);
    if (!record) {
      return { valid: false, reason: 'CHECKPOINT_NOT_FOUND' };
    }
    const recomputed = this._computeChecksum(record.state);
    if (recomputed !== record.checksum) {
      return { valid: false, checkpointId, reason: 'CHECKSUM_MISMATCH' };
    }
    return { valid: true, checkpointId, checksum: record.checksum };
  }

  listCheckpoints() {
    return this.checkpoints
      .slice()
      .reverse()
      .map((c) => ({
        checkpointId: c.checkpointId,
        label: c.label,
        createdAt: c.createdAt,
        checksum: c.checksum,
        devicesCount: c.state.devices.length,
        rulesCount: c.state.rules.length
      }));
  }
}

module.exports = { SnapshotCheckpointer };
