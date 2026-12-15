/**
 * NexusFlow Fleet Ingestion Quota & Burst Governor Engine
 *
 * Tracks per-device sliding-window ingestion volumes, enforces soft/hard message
 * limits per time window, grants configurable burst headroom, and logs quota
 * breach metrics to prevent noisy-neighbor telemetry saturation.
 */

class FleetQuotaManager {
  constructor(options = {}) {
    this.defaultLimitPerWindow = options.defaultLimitPerWindow || 600;
    this.defaultBurstAllowance = options.defaultBurstAllowance || 100;
    this.windowMs = options.windowMs || 60000;
    this.quotas = new Map(); // Map<deviceId, { limit, burstAllowance }>
    this.usageTimestamps = new Map(); // Map<deviceId, number[]>
    this.breachCounts = new Map(); // Map<deviceId, number>
  }

  setDeviceQuota(deviceId, { limit, burstAllowance = 0 } = {}) {
    if (!deviceId || typeof limit !== 'number' || limit <= 0) {
      throw new Error('deviceId and positive numeric limit are required');
    }
    if (typeof burstAllowance !== 'number' || burstAllowance < 0) {
      throw new TypeError('burstAllowance must be a non-negative number');
    }
    this.quotas.set(deviceId, { limit, burstAllowance });
    return this.getDeviceQuota(deviceId);
  }

  getDeviceQuota(deviceId) {
    return this.quotas.get(deviceId) || {
      limit: this.defaultLimitPerWindow,
      burstAllowance: this.defaultBurstAllowance
    };
  }

  _pruneWindow(deviceId, now) {
    const timestamps = this.usageTimestamps.get(deviceId) || [];
    const cutoff = now - this.windowMs;
    while (timestamps.length > 0 && timestamps[0] <= cutoff) {
      timestamps.shift();
    }
    this.usageTimestamps.set(deviceId, timestamps);
    return timestamps;
  }

  /**
   * Evaluate and record an ingestion event against the device quota
   */
  consume(deviceId, count = 1, now = Date.now()) {
    if (!deviceId || typeof count !== 'number' || count <= 0) {
      throw new Error('deviceId and positive count are required');
    }

    const quota = this.getDeviceQuota(deviceId);
    const hardCap = quota.limit + quota.burstAllowance;
    const timestamps = this._pruneWindow(deviceId, now);

    if (timestamps.length + count > hardCap) {
      const prevBreaches = this.breachCounts.get(deviceId) || 0;
      this.breachCounts.set(deviceId, prevBreaches + 1);
      return {
        allowed: false,
        status: 'THROTTLED',
        deviceId,
        currentUsage: timestamps.length,
        limit: quota.limit,
        hardCap,
        remaining: Math.max(0, hardCap - timestamps.length)
      };
    }

    for (let i = 0; i < count; i++) {
      timestamps.push(now);
    }

    const inBurst = timestamps.length > quota.limit;
    return {
      allowed: true,
      status: inBurst ? 'BURSTING' : 'NOMINAL',
      deviceId,
      currentUsage: timestamps.length,
      limit: quota.limit,
      hardCap,
      remaining: Math.max(0, hardCap - timestamps.length)
    };
  }

  getSummary(now = Date.now()) {
    const devices = [];
    const allIds = new Set([...this.quotas.keys(), ...this.usageTimestamps.keys()]);

    for (const deviceId of allIds) {
      const quota = this.getDeviceQuota(deviceId);
      const timestamps = this._pruneWindow(deviceId, now);
      const hardCap = quota.limit + quota.burstAllowance;
      devices.push({
        deviceId,
        currentUsage: timestamps.length,
        limit: quota.limit,
        burstAllowance: quota.burstAllowance,
        hardCap,
        utilizationPct: parseFloat(((timestamps.length / hardCap) * 100).toFixed(1)),
        breachCount: this.breachCounts.get(deviceId) || 0
      });
    }

    return {
      windowMs: this.windowMs,
      trackedDevicesCount: devices.length,
      devices
    };
  }
}

module.exports = { FleetQuotaManager };
