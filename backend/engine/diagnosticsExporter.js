/**
 * NexusFlow Unified Diagnostics & Compliance Bundle Exporter
 *
 * Compiles a downloadable snapshot of active pipeline telemetry health, registered
 * AST rules, resilience status, SLA metrics, audit chain verification, and
 * project reference metadata for post-mortem inspection and review submissions.
 */

class DiagnosticsExporter {
  static buildBundle({
    pipeline,
    circuitBreaker,
    dlq,
    slaTracker,
    auditTrail,
    healthScoreEngine,
    thresholdAdvisor,
    webhookDispatcher
  }) {
    const devices = pipeline.getDevices();
    const sla = slaTracker.getSlaReport();
    const cbStatus = circuitBreaker.getStatus();

    return {
      schemaVersion: '1.0.0',
      service: 'NexusFlow IoT Telemetry & Rule Engine',
      referenceNo: 'ITS/WEB/1793',
      exportedAt: new Date().toISOString(),
      pipeline: {
        stats: pipeline.getStats(),
        devicesCount: devices.length,
        devices,
        rulesCount: pipeline.getRules().length,
        rules: pipeline.getRules()
      },
      resilience: {
        circuitBreaker: cbStatus,
        deadLetterQueue: dlq.getMetrics()
      },
      sla,
      auditIntegrity: auditTrail.verifyChainIntegrity(),
      fleetHealth: healthScoreEngine.computeFleetHealth({
        deviceIds: devices.map((d) => d.deviceId),
        circuitBreakerState: cbStatus.state,
        sloStatus: sla.sloStatus
      }),
      thresholdRecommendations: thresholdAdvisor.getAllRecommendations(),
      webhooksConfigured: webhookDispatcher.listWebhooks().length
    };
  }
}

module.exports = { DiagnosticsExporter };
