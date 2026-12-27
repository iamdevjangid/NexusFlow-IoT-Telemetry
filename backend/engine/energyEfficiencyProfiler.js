class EnergyEfficiencyProfiler {
  constructor(options = {}) {
    this.historyLimit = options.historyLimit || 100;
    this.profiles = new Map();
    this.samples = new Map();
  }

  registerProfile(config) {
    if (!config || typeof config !== 'object') {
      throw new Error('Efficiency profile config must be an object');
    }
    const {
      deviceId,
      baselineEfficiencyPct = 80,
      maxDegradationPct = 15,
      inputUnit = 'kW',
      outputUnit = 'kW'
    } = config;

    if (!deviceId || typeof deviceId !== 'string' || !deviceId.trim()) {
      throw new Error('deviceId must be a non-empty string');
    }
    const baseline = Number(baselineEfficiencyPct);
    const maxDeg = Number(maxDegradationPct);
    if (!Number.isFinite(baseline) || baseline <= 0 || baseline > 100) {
      throw new Error('baselineEfficiencyPct must be between 0 and 100');
    }
    if (!Number.isFinite(maxDeg) || maxDeg < 0 || maxDeg >= 100) {
      throw new Error('maxDegradationPct must be in [0, 100)');
    }

    const profile = {
      deviceId: deviceId.trim(),
      baselineEfficiencyPct: baseline,
      minAcceptablePct: Number((baseline - maxDeg).toFixed(2)),
      maxDegradationPct: maxDeg,
      inputUnit,
      outputUnit
    };
    this.profiles.set(profile.deviceId, profile);
    if (!this.samples.has(profile.deviceId)) {
      this.samples.set(profile.deviceId, []);
    }
    return profile;
  }

  recordSample({ deviceId, inputPower, outputWork, timestamp = Date.now() }) {
    if (!deviceId || typeof deviceId !== 'string') {
      throw new Error('deviceId is required');
    }
    const input = Number(inputPower);
    const output = Number(outputWork);
    if (!Number.isFinite(input) || input <= 0) {
      throw new Error('inputPower must be a positive finite number');
    }
    if (!Number.isFinite(output) || output < 0) {
      throw new Error('outputWork must be a non-negative finite number');
    }

    const efficiencyPct = Number(Math.min(100, (output / input) * 100).toFixed(2));
    const profile = this.profiles.get(deviceId) || {
      deviceId,
      baselineEfficiencyPct: 80,
      minAcceptablePct: 65,
      maxDegradationPct: 15,
      inputUnit: 'kW',
      outputUnit: 'kW'
    };

    const wastePct = Number((100 - efficiencyPct).toFixed(2));
    const degraded = efficiencyPct < profile.minAcceptablePct;

    const entry = {
      deviceId,
      inputPower: input,
      outputWork: output,
      efficiencyPct,
      wastePct,
      degraded,
      timestamp
    };

    if (!this.samples.has(deviceId)) {
      this.samples.set(deviceId, []);
    }
    const list = this.samples.get(deviceId);
    list.push(entry);
    if (list.length > this.historyLimit) {
      list.shift();
    }

    return entry;
  }

  getDeviceSummary(deviceId) {
    const history = this.samples.get(deviceId) || [];
    const profile = this.profiles.get(deviceId) || null;
    if (history.length === 0) {
      return {
        deviceId,
        profile,
        samplesCount: 0,
        latest: null,
        avgEfficiencyPct: null,
        degradedCount: 0,
        status: 'NO_DATA'
      };
    }

    const sum = history.reduce((acc, s) => acc + s.efficiencyPct, 0);
    const degradedCount = history.filter((s) => s.degraded).length;
    const latest = history[history.length - 1];

    return {
      deviceId,
      profile,
      samplesCount: history.length,
      latest,
      avgEfficiencyPct: Number((sum / history.length).toFixed(2)),
      degradedCount,
      status: latest.degraded ? 'DEGRADED' : 'OPTIMAL'
    };
  }

  getFleetEfficiencyReport() {
    const deviceIds = new Set([...this.profiles.keys(), ...this.samples.keys()]);
    const devices = Array.from(deviceIds).map((id) => this.getDeviceSummary(id));
    const active = devices.filter((d) => d.avgEfficiencyPct !== null);
    const fleetAvg =
      active.length > 0
        ? Number((active.reduce((a, d) => a + d.avgEfficiencyPct, 0) / active.length).toFixed(2))
        : null;

    return {
      devicesCount: devices.length,
      degradedDevicesCount: devices.filter((d) => d.status === 'DEGRADED').length,
      fleetAvgEfficiencyPct: fleetAvg,
      devices
    };
  }
}

module.exports = { EnergyEfficiencyProfiler };
