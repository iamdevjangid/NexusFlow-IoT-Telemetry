/**
 * NexusFlow Digital Shadow Twin Manager
 *
 * Maintains synchronized desired vs reported operating states for each connected
 * IoT asset and edge gateway, automatically computing numeric delta drift
 * and version increments whenever telemetry updates or operators set targets.
 */

class ShadowTwinManager {
  constructor() {
    this.shadows = new Map(); // Map<deviceId, { version, desired, reported, updatedAt }>
  }

  _ensureShadow(deviceId) {
    if (!deviceId || typeof deviceId !== 'string') {
      throw new Error('Valid deviceId string is required');
    }
    if (!this.shadows.has(deviceId)) {
      this.shadows.set(deviceId, {
        deviceId,
        version: 0,
        desired: {},
        reported: {},
        updatedAt: Date.now()
      });
    }
    return this.shadows.get(deviceId);
  }

  updateReported(deviceId, metric, value, timestamp = Date.now()) {
    const shadow = this._ensureShadow(deviceId);
    shadow.reported[metric] = value;
    shadow.version++;
    shadow.updatedAt = timestamp;
    return this.getShadow(deviceId);
  }

  setDesiredState(deviceId, desiredPatch) {
    if (!desiredPatch || typeof desiredPatch !== 'object' || Array.isArray(desiredPatch)) {
      throw new TypeError('desiredPatch must be a plain key-value object');
    }
    const shadow = this._ensureShadow(deviceId);
    Object.assign(shadow.desired, desiredPatch);
    shadow.version++;
    shadow.updatedAt = Date.now();
    return this.getShadow(deviceId);
  }

  /**
   * Compute divergence between desired setpoints and reported telemetry values
   */
  _computeDelta(desired, reported) {
    const delta = {};
    for (const [key, desiredVal] of Object.entries(desired)) {
      const reportedVal = reported[key];
      if (reportedVal === undefined) {
        delta[key] = { desired: desiredVal, reported: null, divergence: null, status: 'PENDING_TELEMETRY' };
      } else if (typeof desiredVal === 'number' && typeof reportedVal === 'number') {
        const diff = parseFloat((reportedVal - desiredVal).toFixed(4));
        if (Math.abs(diff) > 0.0001) {
          delta[key] = { desired: desiredVal, reported: reportedVal, divergence: diff, status: 'DRIFTING' };
        }
      } else if (desiredVal !== reportedVal) {
        delta[key] = { desired: desiredVal, reported: reportedVal, divergence: null, status: 'MISMATCH' };
      }
    }
    return delta;
  }

  getShadow(deviceId) {
    const shadow = this.shadows.get(deviceId);
    if (!shadow) return null;
    const delta = this._computeDelta(shadow.desired, shadow.reported);
    return {
      deviceId: shadow.deviceId,
      version: shadow.version,
      updatedAt: shadow.updatedAt,
      desired: { ...shadow.desired },
      reported: { ...shadow.reported },
      delta,
      inSync: Object.keys(delta).length === 0
    };
  }

  listShadows() {
    return Array.from(this.shadows.keys()).map((id) => this.getShadow(id));
  }
}

module.exports = { ShadowTwinManager };
