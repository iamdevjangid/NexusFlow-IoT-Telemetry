/**
 * NexusFlow Multi-Asset Incident Correlator & Root-Cause Analyzer
 *
 * Groups cascading alerts across correlated devices within a sliding temporal window,
 * reduces alert fatigue during fleet-wide incidents, and ranks primary root-cause triggers.
 */

class IncidentCorrelator {
  constructor(options = {}) {
    this.correlationWindowMs = options.correlationWindowMs || 15000; // 15s sliding window
    this.maxIncidents = options.maxIncidents || 100;
    this.incidents = [];
    this.dependencyGraph = new Map(); // Map<upstreamDeviceId, Set<downstreamDeviceId>>
  }

  /**
   * Define causal topology relationship between edge nodes
   */
  addDependency(upstreamDeviceId, downstreamDeviceId) {
    if (!this.dependencyGraph.has(upstreamDeviceId)) {
      this.dependencyGraph.set(upstreamDeviceId, new Set());
    }
    this.dependencyGraph.get(upstreamDeviceId).add(downstreamDeviceId);
  }

  /**
   * Ingest an alert event and correlate into an active incident cluster or open a new incident
   */
  ingestAlert(alert) {
    const timestamp = alert.timestamp || Date.now();
    const severityWeight = alert.severity === 'CRITICAL' ? 3 : alert.severity === 'WARNING' ? 2 : 1;

    // Look for an open cluster within correlationWindowMs
    let targetCluster = null;
    for (let i = this.incidents.length - 1; i >= 0; i--) {
      const cluster = this.incidents[i];
      if (timestamp - cluster.lastUpdatedAt <= this.correlationWindowMs) {
        if (this._areRelated(cluster, alert)) {
          targetCluster = cluster;
          break;
        }
      }
    }

    if (!targetCluster) {
      targetCluster = {
        incidentId: `INC-${timestamp}-${this.incidents.length + 1}`,
        startedAt: timestamp,
        lastUpdatedAt: timestamp,
        rootCauseDeviceId: alert.deviceId,
        rootCauseRuleId: alert.ruleId,
        highestSeverity: alert.severity || 'WARNING',
        severityScore: severityWeight,
        affectedDevices: new Set([alert.deviceId]),
        alerts: [alert]
      };
      this.incidents.push(targetCluster);
      if (this.incidents.length > this.maxIncidents) {
        this.incidents.shift();
      }
    } else {
      targetCluster.lastUpdatedAt = Math.max(targetCluster.lastUpdatedAt, timestamp);
      targetCluster.affectedDevices.add(alert.deviceId);
      targetCluster.alerts.push(alert);

      if (severityWeight > targetCluster.severityScore) {
        targetCluster.highestSeverity = alert.severity;
        targetCluster.severityScore = severityWeight;
      }

      // If incoming alert is an upstream root dependency for current root, promote it
      if (this._isUpstreamOf(alert.deviceId, targetCluster.rootCauseDeviceId)) {
        targetCluster.rootCauseDeviceId = alert.deviceId;
        targetCluster.rootCauseRuleId = alert.ruleId;
      }
    }

    return this._serializeCluster(targetCluster);
  }

  _isUpstreamOf(candidateUpstream, candidateDownstream) {
    const deps = this.dependencyGraph.get(candidateUpstream);
    return deps ? deps.has(candidateDownstream) : false;
  }

  _areRelated(cluster, alert) {
    if (cluster.affectedDevices.has(alert.deviceId)) return true;
    for (const existingDev of cluster.affectedDevices) {
      if (this._isUpstreamOf(existingDev, alert.deviceId) || this._isUpstreamOf(alert.deviceId, existingDev)) {
        return true;
      }
    }
    // Same severity category storm within narrow temporal window also correlates
    return cluster.highestSeverity === alert.severity;
  }

  _serializeCluster(cluster) {
    return {
      incidentId: cluster.incidentId,
      startedAt: cluster.startedAt,
      lastUpdatedAt: cluster.lastUpdatedAt,
      rootCauseDeviceId: cluster.rootCauseDeviceId,
      rootCauseRuleId: cluster.rootCauseRuleId,
      highestSeverity: cluster.highestSeverity,
      blastRadius: cluster.affectedDevices.size,
      affectedDevices: Array.from(cluster.affectedDevices),
      alertCount: cluster.alerts.length,
      suppressedNoiseCount: Math.max(0, cluster.alerts.length - 1)
    };
  }

  getCorrelatedIncidents(limit = 20) {
    return this.incidents
      .slice(-limit)
      .reverse()
      .map((c) => this._serializeCluster(c));
  }

  clear() {
    this.incidents = [];
  }
}

module.exports = { IncidentCorrelator };
