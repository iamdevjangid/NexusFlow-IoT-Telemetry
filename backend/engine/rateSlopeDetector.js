/**
 * NexusFlow Rate-of-Change (dV/dt) & Sudden Ramp Spike Detector
 *
 * Tracks instantaneous first-derivative slope and second-order acceleration across
 * consecutive telemetry frames, detecting sudden physical thermal runaways or shock
 * drops before static upper/lower bounds are reached.
 */

class RateSlopeDetector {
  constructor(options = {}) {
    this.maxSlopeLimits = new Map(); // Map<metric, maxUnitsPerSec>
    this.previousSamples = new Map(); // Map<`${deviceId}:${metric}`, { value, timestamp, prevSlope }>
    this.recentAnomalies = [];
    this.maxAnomalies = options.maxAnomalies || 100;
  }

  setSlopeLimit(metric, maxAbsUnitsPerSec) {
    if (!metric || typeof maxAbsUnitsPerSec !== 'number' || maxAbsUnitsPerSec <= 0) {
      throw new Error('metric and positive numeric maxAbsUnitsPerSec are required');
    }
    this.maxSlopeLimits.set(metric, maxAbsUnitsPerSec);
  }

  evaluate(deviceId, metric, value, timestamp = Date.now()) {
    if (!deviceId || !metric || typeof value !== 'number' || Number.isNaN(value)) {
      return null;
    }

    const key = `${deviceId}:${metric}`;
    const prev = this.previousSamples.get(key);

    if (!prev) {
      this.previousSamples.set(key, { value, timestamp, prevSlope: 0 });
      return { deviceId, metric, slopePerSec: 0, accelerationPerSec2: 0, spikeDetected: false };
    }

    const dtSec = (timestamp - prev.timestamp) / 1000;
    if (dtSec <= 0) {
      return { deviceId, metric, slopePerSec: prev.prevSlope, accelerationPerSec2: 0, spikeDetected: false };
    }

    const slopePerSec = parseFloat(((value - prev.value) / dtSec).toFixed(4));
    const accelerationPerSec2 = parseFloat(((slopePerSec - prev.prevSlope) / dtSec).toFixed(4));
    this.previousSamples.set(key, { value, timestamp, prevSlope: slopePerSec });

    const limit = this.maxSlopeLimits.get(metric);
    const spikeDetected = limit !== undefined && Math.abs(slopePerSec) > limit;

    if (spikeDetected) {
      this.recentAnomalies.push({
        deviceId,
        metric,
        slopePerSec,
        accelerationPerSec2,
        limitPerSec: limit,
        direction: slopePerSec > 0 ? 'RAPID_RISE' : 'RAPID_DROP',
        timestamp
      });
      if (this.recentAnomalies.length > this.maxAnomalies) {
        this.recentAnomalies.shift();
      }
    }

    return {
      deviceId,
      metric,
      slopePerSec,
      accelerationPerSec2,
      spikeDetected
    };
  }

  getLatestSlope(deviceId, metric) {
    const prev = this.previousSamples.get(`${deviceId}:${metric}`);
    if (!prev) return null;
    return {
      deviceId,
      metric,
      lastValue: prev.value,
      lastTimestamp: prev.timestamp,
      slopePerSec: prev.prevSlope
    };
  }

  getSlopeAlerts(limit = 30) {
    return this.recentAnomalies.slice(-limit).reverse();
  }
}

module.exports = { RateSlopeDetector };
