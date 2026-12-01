/**
 * NexusFlow Sensor Drift & Affine Calibration Engine
 *
 * Compensates for physical transducer zero-point offset drift, gain scaling errors,
 * and stuck-at-constant hardware faults in industrial IoT telemetry streams.
 */

class DriftCalibrationEngine {
  constructor(options = {}) {
    this.stuckThresholdCount = options.stuckThresholdCount || 5;
    this.profiles = new Map(); // Map<`${deviceId}:${metric}`, { gain, offset, unit }>
    this.recentRaw = new Map(); // Map<`${deviceId}:${metric}`, number[]>
    this.faults = new Map(); // Map<`${deviceId}:${metric}`, { stuck: boolean, lastChangeAt: number }>
  }

  /**
   * Register linear affine calibration parameters: calibrated = gain * raw + offset
   */
  setCalibrationProfile(deviceId, metric, { gain = 1.0, offset = 0.0, unit = '' } = {}) {
    if (!deviceId || !metric) {
      throw new Error('deviceId and metric are required for calibration profile');
    }
    if (typeof gain !== 'number' || Number.isNaN(gain) || typeof offset !== 'number' || Number.isNaN(offset)) {
      throw new TypeError('gain and offset must be valid numbers');
    }
    const key = `${deviceId}:${metric}`;
    this.profiles.set(key, { gain, offset, unit, updatedAt: Date.now() });
    return this.profiles.get(key);
  }

  getCalibrationProfile(deviceId, metric) {
    return this.profiles.get(`${deviceId}:${metric}`) || { gain: 1.0, offset: 0.0, unit: '' };
  }

  /**
   * Apply calibration and inspect stream for frozen/stuck-at sensor faults
   */
  processReading(deviceId, metric, rawValue, timestamp = Date.now()) {
    const key = `${deviceId}:${metric}`;
    const val = Number(rawValue);
    if (Number.isNaN(val)) {
      throw new TypeError(`Invalid numeric telemetry value: ${rawValue}`);
    }

    const profile = this.getCalibrationProfile(deviceId, metric);
    const calibratedValue = parseFloat((val * profile.gain + profile.offset).toFixed(4));

    // Track recent raw values for stuck-sensor detection
    if (!this.recentRaw.has(key)) {
      this.recentRaw.set(key, []);
    }
    const history = this.recentRaw.get(key);
    const prevVal = history.length > 0 ? history[history.length - 1] : null;
    history.push(val);
    if (history.length > this.stuckThresholdCount) {
      history.shift();
    }

    const isStuck =
      history.length >= this.stuckThresholdCount &&
      history.every((v) => v === history[0]);

    const prevFault = this.faults.get(key) || { stuck: false, lastChangeAt: timestamp };
    const lastChangeAt = prevVal !== null && prevVal !== val ? timestamp : prevFault.lastChangeAt;
    this.faults.set(key, { stuck: isStuck, lastChangeAt, consecutiveIdentical: isStuck ? history.length : 1 });

    return {
      deviceId,
      metric,
      rawValue: val,
      calibratedValue,
      gain: profile.gain,
      offset: profile.offset,
      stuckFault: isStuck,
      timestamp
    };
  }

  getStatusSummary() {
    const activeProfiles = [];
    for (const [key, prof] of this.profiles.entries()) {
      const [deviceId, metric] = key.split(':');
      activeProfiles.push({ deviceId, metric, ...prof });
    }
    const stuckSensors = [];
    for (const [key, fault] of this.faults.entries()) {
      if (fault.stuck) {
        const [deviceId, metric] = key.split(':');
        stuckSensors.push({ deviceId, metric, ...fault });
      }
    }
    return {
      calibratedChannels: activeProfiles.length,
      profiles: activeProfiles,
      stuckSensorsCount: stuckSensors.length,
      stuckSensors
    };
  }

  reset() {
    this.profiles.clear();
    this.recentRaw.clear();
    this.faults.clear();
  }
}

module.exports = { DriftCalibrationEngine };
