class ShiftHandoverEngine {
  constructor(options = {}) {
    this.maxHistory = options.maxHistory || 25;
    this.history = [];
  }

  generateReport({
    pipeline,
    escalationEngine = null,
    healthScoreEngine = null,
    slaTracker = null,
    circuitBreaker = null,
    dlq = null,
    playbookEngine = null,
    outgoingOperator = 'shift_outgoing',
    incomingOperator = 'shift_incoming',
    notes = ''
  }) {
    if (!pipeline || typeof pipeline.getDevices !== 'function' || typeof pipeline.getStats !== 'function') {
      throw new Error('ShiftHandoverEngine requires a valid TelemetryPipeline instance');
    }

    const devices = pipeline.getDevices();
    const stats = pipeline.getStats();
    const sla = slaTracker ? slaTracker.getSlaReport() : { sloStatus: 'UNKNOWN', latencyMs: { p95: 0 } };
    const cbStatus = circuitBreaker ? circuitBreaker.getStatus() : { state: 'UNKNOWN' };
    const dlqMetrics = dlq ? dlq.getMetrics() : { currentDepth: 0 };

    const fleetHealth = healthScoreEngine
      ? healthScoreEngine.computeFleetHealth({
          deviceIds: devices.map((d) => d.deviceId),
          circuitBreakerState: cbStatus.state,
          sloStatus: sla.sloStatus
        })
      : { fleetScore: 100, status: 'UNKNOWN' };

    const escalationSummary = escalationEngine
      ? escalationEngine.getSummary()
      : { counts: { open: 0, acknowledged: 0, resolved: 0 }, incidents: [] };

    const activeIncidents = escalationSummary.incidents
      .filter((inc) => inc.status === 'OPEN' || inc.status === 'ACKNOWLEDGED')
      .map((inc) => {
        const rec = playbookEngine ? playbookEngine.recommendForRule(inc.ruleId) : null;
        return {
          alertId: inc.alertId,
          deviceId: inc.deviceId,
          ruleId: inc.ruleId,
          severity: inc.severity,
          status: inc.status,
          currentTier: inc.currentTier,
          occurrences: inc.occurrences,
          recommendedCommand: rec && rec.playbook ? rec.playbook.recommendedCommand : null,
          playbookTitle: rec && rec.playbook ? rec.playbook.title : null
        };
      });

    const report = {
      handoverId: `handover_${Date.now()}_${this.history.length + 1}`,
      generatedAt: new Date().toISOString(),
      outgoingOperator: String(outgoingOperator || 'shift_outgoing').trim(),
      incomingOperator: String(incomingOperator || 'shift_incoming').trim(),
      notes: typeof notes === 'string' ? notes.trim() : '',
      fleetSummary: {
        devicesCount: devices.length,
        totalIngested: stats.totalIngested,
        totalAlerts: stats.totalAlerts,
        fleetHealth
      },
      resilience: {
        circuitBreakerState: cbStatus.state,
        dlqDepth: dlqMetrics.currentDepth !== undefined ? dlqMetrics.currentDepth : (dlqMetrics.size || 0),
        sloStatus: sla.sloStatus,
        p95LatencyMs: sla.latencyMs ? sla.latencyMs.p95 : 0
      },
      activeIncidentsCount: activeIncidents.length,
      activeIncidents
    };

    report.markdown = this.formatMarkdown(report);
    this.history.unshift(report);
    if (this.history.length > this.maxHistory) {
      this.history.pop();
    }

    return report;
  }

  formatMarkdown(report) {
    const lines = [
      `# NexusFlow Shift Handover (${report.handoverId})`,
      `- **Generated:** ${report.generatedAt}`,
      `- **Outgoing:** ${report.outgoingOperator} -> **Incoming:** ${report.incomingOperator}`,
      `- **Fleet:** ${report.fleetSummary.devicesCount} devices | Ingested: ${report.fleetSummary.totalIngested} | Alerts: ${report.fleetSummary.totalAlerts}`,
      `- **Resilience:** Circuit=${report.resilience.circuitBreakerState} | SLO=${report.resilience.sloStatus} | p95=${report.resilience.p95LatencyMs}ms`,
      `- **Active Incidents Requiring Handoff:** ${report.activeIncidentsCount}`
    ];

    if (report.notes) {
      lines.push(`- **Operator Notes:** ${report.notes}`);
    }

    for (const inc of report.activeIncidents) {
      lines.push(
        `  - [${inc.severity}] ${inc.alertId} (${inc.status}, Tier=${inc.currentTier}) -> Cmd: ${inc.recommendedCommand || 'NONE'}`
      );
    }

    return lines.join('\n');
  }

  listReports(limit = 10) {
    return this.history.slice(0, Math.max(1, Number(limit) || 10));
  }
}

module.exports = { ShiftHandoverEngine };
