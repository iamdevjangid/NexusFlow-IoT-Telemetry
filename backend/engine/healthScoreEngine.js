/**
 * NexusFlow Composite Asset & Fleet Health Score Engine
 *
 * Computes a normalized 0-100 operational health index per edge device and across
 * the entire connected fleet, weighing alert severity penalties, calibration
 * stuck-sensor faults, SLA budget posture, and circuit breaker state.
 */

class HealthScoreEngine {
  constructor() {
    this.devicePenalties = new Map(); // Map<deviceId, { criticals: number, warnings: number, stuckFault: boolean }>
  }

  recordAlertPenalty(deviceId, severity = 'WARNING') {
    if (!deviceId) return;
    const state = this.devicePenalties.get(deviceId) || { criticals: 0, warnings: 0, stuckFault: false };
    if (severity === 'CRITICAL') state.criticals++;
    else state.warnings++;
    this.devicePenalties.set(deviceId, state);
  }

  recordRecovery(deviceId) {
    if (!deviceId) return;
    this.devicePenalties.set(deviceId, { criticals: 0, warnings: 0, stuckFault: false });
  }

  setStuckSensorFault(deviceId, isStuck) {
    if (!deviceId) return;
    const state = this.devicePenalties.get(deviceId) || { criticals: 0, warnings: 0, stuckFault: false };
    state.stuckFault = Boolean(isStuck);
    this.devicePenalties.set(deviceId, state);
  }

  computeDeviceHealth(deviceId) {
    const state = this.devicePenalties.get(deviceId) || { criticals: 0, warnings: 0, stuckFault: false };
    let score = 100;
    score -= Math.min(60, state.criticals * 30);
    score -= Math.min(30, state.warnings * 10);
    if (state.stuckFault) score -= 25;

    score = Math.max(0, Math.min(100, score));
    const grade = score >= 90 ? 'OPTIMAL' : score >= 70 ? 'DEGRADED' : 'CRITICAL';

    return {
      deviceId,
      healthScore: score,
      grade,
      penalties: { ...state }
    };
  }

  computeFleetHealth({ deviceIds = [], circuitBreakerState = 'CLOSED', sloStatus = 'HEALTHY' } = {}) {
    const ids = deviceIds.length > 0 ? deviceIds : Array.from(this.devicePenalties.keys());
    const breakdown = ids.map((id) => this.computeDeviceHealth(id));

    let avgScore = breakdown.length > 0
      ? breakdown.reduce((sum, item) => sum + item.healthScore, 0) / breakdown.length
      : 100;

    if (circuitBreakerState === 'OPEN') avgScore -= 25;
    else if (circuitBreakerState === 'HALF_OPEN') avgScore -= 10;

    if (sloStatus !== 'HEALTHY') avgScore -= 10;

    const fleetScore = Math.max(0, Math.min(100, parseFloat(avgScore.toFixed(1))));
    const fleetGrade = fleetScore >= 90 ? 'OPTIMAL' : fleetScore >= 70 ? 'DEGRADED' : 'CRITICAL';

    return {
      fleetHealthScore: fleetScore,
      fleetGrade,
      deviceCount: breakdown.length,
      circuitBreakerState,
      sloStatus,
      devices: breakdown
    };
  }
}

module.exports = { HealthScoreEngine };
