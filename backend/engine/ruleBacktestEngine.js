const { TelemetryBuffer } = require('./telemetryBuffer');
const { RuleEvaluator } = require('./ruleEvaluator');

class RuleBacktestEngine {
  static extractBufferedSamples(telemetryBuffer, filters = {}) {
    if (!telemetryBuffer || !(telemetryBuffer.deviceBuffers instanceof Map)) {
      return [];
    }
    const { deviceId = null, metric = null } = filters;
    const samples = [];

    for (const [devId, metricsMap] of telemetryBuffer.deviceBuffers.entries()) {
      if (deviceId && devId !== deviceId) continue;
      for (const [metricName, series] of metricsMap.entries()) {
        if (metric && metricName !== metric) continue;
        for (const point of series) {
          samples.push({
            deviceId: devId,
            metric: metricName,
            value: point.value,
            timestamp: point.timestamp
          });
        }
      }
    }

    samples.sort((a, b) => a.timestamp - b.timestamp);
    return samples;
  }

  runBacktest(rule, samples) {
    if (!rule || typeof rule !== 'object' || !rule.id || !rule.condition) {
      throw new Error('Candidate rule must define a unique id and condition');
    }
    if (!Array.isArray(samples) || samples.length === 0) {
      throw new Error('Backtest requires a non-empty array of telemetry samples');
    }

    const baseTs = Date.now();
    const ordered = samples.map((s, idx) => {
      if (!s || typeof s !== 'object' || !s.deviceId || !s.metric) {
        throw new Error(`Invalid sample at index ${idx}: deviceId and metric are required`);
      }
      const numVal = Number(s.value);
      if (!Number.isFinite(numVal)) {
        throw new Error(`Invalid numeric value at index ${idx}`);
      }
      const ts = s.timestamp !== undefined ? Number(s.timestamp) : baseTs + idx * 1000;
      if (!Number.isFinite(ts)) {
        throw new Error(`Invalid timestamp at index ${idx}`);
      }
      return {
        deviceId: String(s.deviceId),
        metric: String(s.metric),
        value: numVal,
        timestamp: ts
      };
    });

    ordered.sort((a, b) => a.timestamp - b.timestamp);

    const buffer = new TelemetryBuffer(Number.MAX_SAFE_INTEGER, Math.max(1000, ordered.length + 10));
    const evaluator = new RuleEvaluator(buffer);
    evaluator.registerRule(rule);

    const alerts = [];
    const recoveries = [];
    const affectedDevices = new Set();

    evaluator.on('recovery', (event) => {
      recoveries.push(event);
    });

    for (const sample of ordered) {
      const triggered = evaluator.processTelemetry(
        sample.deviceId,
        sample.metric,
        sample.value,
        sample.timestamp
      );
      for (const alert of triggered) {
        alerts.push(alert);
        affectedDevices.add(alert.deviceId);
      }
    }

    const samplesEvaluated = ordered.length;
    const triggeredCount = alerts.length;
    const triggerRatePct = Number(((triggeredCount / samplesEvaluated) * 100).toFixed(2));

    return {
      ruleId: rule.id,
      ruleName: rule.name || rule.id,
      samplesEvaluated,
      timeWindowMs: ordered[ordered.length - 1].timestamp - ordered[0].timestamp,
      triggeredCount,
      recoveryCount: recoveries.length,
      triggerRatePct,
      affectedDevices: Array.from(affectedDevices),
      firstTriggeredAt: alerts.length > 0 ? alerts[0].timestamp : null,
      lastTriggeredAt: alerts.length > 0 ? alerts[alerts.length - 1].timestamp : null,
      alerts,
      recoveries
    };
  }

  compareCandidates(rules, samples) {
    if (!Array.isArray(rules) || rules.length === 0) {
      throw new Error('Comparison requires a non-empty array of candidate rules');
    }

    const results = rules.map((r) => {
      const report = this.runBacktest(r, samples);
      return {
        ruleId: report.ruleId,
        ruleName: report.ruleName,
        triggeredCount: report.triggeredCount,
        recoveryCount: report.recoveryCount,
        triggerRatePct: report.triggerRatePct,
        affectedDevicesCount: report.affectedDevices.length
      };
    });

    const firingCandidates = results.filter((r) => r.triggeredCount > 0);
    const pool = firingCandidates.length > 0 ? firingCandidates : results;
    const lowestNoise = pool.reduce((best, cur) =>
      cur.triggeredCount < best.triggeredCount ? cur : best
    );

    return {
      samplesEvaluated: samples.length,
      candidates: results,
      lowestNoiseRuleId: lowestNoise.ruleId
    };
  }
}

module.exports = { RuleBacktestEngine };
