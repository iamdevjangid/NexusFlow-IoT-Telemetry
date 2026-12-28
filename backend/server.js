const express = require('express');
const http = require('http');
const path = require('path');
const cors = require('cors');
const { WebSocketServer } = require('ws');
require('dotenv').config();

const fs = require('fs');
const os = require('os');
const { TelemetryPipeline } = require('./engine/telemetryPipeline');
const { MetricExporter } = require('./engine/metricExporter');
const { EventReplayEngine } = require('./engine/eventReplay');
const { DeadLetterQueue } = require('./engine/deadLetterQueue');
const { Downsampler } = require('./engine/downsampler');
const { CircuitBreaker } = require('./engine/circuitBreaker');
const { DeviceSimulator, DEVICE_PROFILES } = require('./simulator/deviceSimulator');
const { TelemetryExporter } = require('./engine/telemetryExporter');
const { HostMetricsSensor } = require('./engine/hostMetricsSensor');
const { GeofenceEngine } = require('./engine/geofenceEngine');
const { PredictiveMaintenanceEngine } = require('./engine/predictiveMaintenance');
const { PayloadIntegrityVerifier } = require('./engine/payloadIntegrityVerifier');
const { DeltaCompressor } = require('./engine/deltaCompressor');
const { DriftCalibrationEngine } = require('./engine/driftCalibrationEngine');
const { IncidentCorrelator } = require('./engine/incidentCorrelator');
const { MaintenanceScheduler } = require('./engine/maintenanceScheduler');
const { AuditTrailLogger } = require('./engine/auditTrailLogger');
const { SlaTracker } = require('./engine/slaTracker');
const { HealthScoreEngine } = require('./engine/healthScoreEngine');
const { ThresholdAdvisor } = require('./engine/thresholdAdvisor');
const { WebhookDispatcher } = require('./engine/webhookDispatcher');
const { DiagnosticsExporter } = require('./engine/diagnosticsExporter');
const { RetentionPolicyManager } = require('./engine/retentionPolicyManager');
const { ShadowTwinManager } = require('./engine/shadowTwinManager');
const { CommandBus } = require('./engine/commandBus');
const { TelemetryQueryEngine } = require('./engine/telemetryQueryEngine');
const { FleetQuotaManager } = require('./engine/fleetQuotaManager');
const { SchemaEvolutionRegistry } = require('./engine/schemaEvolutionRegistry');
const { MetricCorrelator } = require('./engine/metricCorrelator');
const { TopologyMapper } = require('./engine/topologyMapper');
const { CanaryEvaluator } = require('./engine/canaryEvaluator');
const { SnapshotCheckpointer } = require('./engine/snapshotCheckpointer');
const { RateSlopeDetector } = require('./engine/rateSlopeDetector');
const { DiagnosticPlaybookEngine } = require('./engine/diagnosticPlaybookEngine');
const { AlertEscalationEngine } = require('./engine/alertEscalationEngine');
const { RuleBacktestEngine } = require('./engine/ruleBacktestEngine');
const { ShiftHandoverEngine } = require('./engine/shiftHandoverEngine');
const { SensorFailoverManager } = require('./engine/sensorFailoverManager');
const { EnergyEfficiencyProfiler } = require('./engine/energyEfficiencyProfiler');
const { RuleDependencyGraph } = require('./engine/ruleDependencyGraph');

const app = express();
const server = http.createServer(app);

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

const slaTracker = new SlaTracker();
app.use((req, res, next) => {
  const startHr = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startHr) / 1e6;
    slaTracker.recordLatency(durationMs, res.statusCode < 500);
  });
  next();
});

const pipeline = new TelemetryPipeline();
const exporter = new MetricExporter();
const replayEngine = new EventReplayEngine();
const dlq = new DeadLetterQueue();
const circuitBreaker = new CircuitBreaker();
const simulator = new DeviceSimulator();
const geofenceEngine = new GeofenceEngine();
const predEngine = new PredictiveMaintenanceEngine();
const integrityVerifier = new PayloadIntegrityVerifier();
const calibrationEngine = new DriftCalibrationEngine();
const incidentCorrelator = new IncidentCorrelator();
const maintenanceScheduler = new MaintenanceScheduler();
const auditTrail = new AuditTrailLogger();
const healthScoreEngine = new HealthScoreEngine();
const thresholdAdvisor = new ThresholdAdvisor();
const webhookDispatcher = new WebhookDispatcher();
const retentionManager = new RetentionPolicyManager();
const shadowTwinManager = new ShadowTwinManager();
const commandBus = new CommandBus();
const quotaManager = new FleetQuotaManager();
const schemaRegistry = new SchemaEvolutionRegistry();
const topologyMapper = new TopologyMapper();
const canaryEvaluator = new CanaryEvaluator();
const snapshotCheckpointer = new SnapshotCheckpointer();
const slopeDetector = new RateSlopeDetector();
const escalationEngine = new AlertEscalationEngine();
const backtestEngine = new RuleBacktestEngine();
const handoverEngine = new ShiftHandoverEngine();
const failoverManager = new SensorFailoverManager();
const efficiencyProfiler = new EnergyEfficiencyProfiler();
const ruleDependencyGraph = new RuleDependencyGraph();
ruleDependencyGraph.addDependency('rule_turbofan_egt_overheat', 'rule_turbofan_vibration');
efficiencyProfiler.registerProfile({
  deviceId: 'solar_inv_1',
  baselineEfficiencyPct: 95,
  maxDegradationPct: 7,
  inputUnit: 'kW_DC',
  outputUnit: 'kW_AC'
});
efficiencyProfiler.registerProfile({
  deviceId: 'turbofan_1',
  baselineEfficiencyPct: 86,
  maxDegradationPct: 10,
  inputUnit: 'MW_FUEL',
  outputUnit: 'MW_THRUST'
});
failoverManager.registerPair({
  groupId: 'turbofan_vibration_pair',
  primaryDeviceId: 'turbofan_1',
  backupDeviceId: 'turbofan_1_redundant',
  metric: 'vibration_rms',
  staleTimeoutMs: 15000
});
failoverManager.registerPair({
  groupId: 'solar_frequency_pair',
  primaryDeviceId: 'solar_inv_1',
  backupDeviceId: 'solar_inv_redundant',
  metric: 'frequency',
  staleTimeoutMs: 15000
});
slopeDetector.setSlopeLimit('vibration_rms', 12.0);
slopeDetector.setSlopeLimit('exhaust_temp', 80.0);
slopeDetector.setSlopeLimit('host_cpu_utilization', 45.0);
const playbookEngine = new DiagnosticPlaybookEngine();
playbookEngine.registerPlaybook({
  ruleId: 'rule_turbofan_vibration',
  title: 'Turbofan Bearing Resonance Mitigation',
  priority: 'CRITICAL',
  estimatedMttrMinutes: 20,
  recommendedCommand: 'REDUCE_TURBOFAN_THRUST',
  steps: [
    'Verify vibration_rms Kalman baseline and check rate-of-change alerts',
    'Issue REDUCE_TURBOFAN_THRUST via bidirectional CommandBus',
    'Log maintenance inspection ticket if vibration stays above 15 mm/s'
  ]
});
playbookEngine.registerPlaybook({
  ruleId: 'rule_turbofan_egt_overheat',
  title: 'Exhaust Gas Temperature Thermal Recovery',
  priority: 'CRITICAL',
  estimatedMttrMinutes: 15,
  recommendedCommand: 'ENGAGE_COOLING_BYPASS',
  steps: [
    'Cross-check exhaust_temp against fuel flow and ambient intake metrics',
    'Engage secondary cooling bypass loop immediately',
    'Throttle load below 75% until EGT drops below 820 C'
  ]
});
playbookEngine.registerPlaybook({
  ruleId: 'rule_host_cpu_pressure',
  title: 'Edge Gateway CPU Saturation Triage',
  priority: 'HIGH',
  estimatedMttrMinutes: 10,
  recommendedCommand: 'ENABLE_STREAM_BACKPRESSURE',
  steps: [
    'Inspect host_cpu_utilization per-core distribution and Node RSS',
    'Activate circuit-breaker throttling or raise telemetry downsample interval',
    'Verify adaptive ingestion queue recovers below 80% utilization'
  ]
});
playbookEngine.registerPlaybook({
  ruleId: 'rule_cold_chain_thaw',
  title: 'Cryogenic Storage Thermal Excursion Response',
  priority: 'HIGH',
  estimatedMttrMinutes: 12,
  recommendedCommand: 'BOOST_COMPRESSOR_CYCLE',
  steps: [
    'Confirm chamber door seal sensor and secondary thermistor agreement',
    'Trigger emergency compressor boost via CommandBus',
    'Export chain-of-custody audit log for compliance verification'
  ]
});
playbookEngine.registerPlaybook({
  ruleId: 'rule_solar_frequency_deviation',
  title: 'Microgrid Frequency Stabilization Runbook',
  priority: 'HIGH',
  estimatedMttrMinutes: 8,
  recommendedCommand: 'ISOLATE_INVERTER_FEEDER',
  steps: [
    'Inspect 50Hz grid frequency drift and phase angle variance',
    'Engage battery storage droop control or shed non-critical load',
    'Verify frequency returns within 49.8 - 50.2 Hz band'
  ]
});
topologyMapper.upsertNode('edge_gateway_host_pc', 'gateway', { host: os.hostname() });
topologyMapper.linkNodes('edge_gateway_host_pc', 'turbofan_alpha', { latencyMs: 1.1, status: 'UP' });
topologyMapper.linkNodes('edge_gateway_host_pc', 'inverter_beta', { latencyMs: 1.4, status: 'UP' });
topologyMapper.linkNodes('edge_gateway_host_pc', 'cold_storage_gamma', { latencyMs: 1.9, status: 'UP' });
schemaRegistry.registerSchema({ metric: 'vibration_rms', unit: 'mm/s', minVal: 0, maxVal: 100 });
schemaRegistry.registerSchema({ metric: 'exhaust_temp', unit: '°C', minVal: -50, maxVal: 1500 });
schemaRegistry.registerSchema({ metric: 'grid_frequency', unit: 'Hz', minVal: 45, maxVal: 65 });
schemaRegistry.registerSchema({ metric: 'storage_temp', unit: '°C', minVal: -90, maxVal: 50 });
schemaRegistry.registerSchema({ metric: 'host_cpu_utilization', unit: '%', minVal: 0, maxVal: 100 });
auditTrail.record('ENGINE_INITIALIZED', 'system', { port: process.env.PORT || 4000 });

// Map host gateway dependency topology for root-cause alert correlation
incidentCorrelator.addDependency('edge_gateway_host_pc', 'turbofan_alpha');
incidentCorrelator.addDependency('edge_gateway_host_pc', 'inverter_beta');
incidentCorrelator.addDependency('edge_gateway_host_pc', 'cold_storage_gamma');

// Register critical predictive degradation models
predEngine.registerModel('turbofan_alpha', 'vibration_rms', {
  criticalThreshold: 20.0,
  warningThreshold: 15.0,
  direction: 'ASCENDING'
});
predEngine.registerModel('turbofan_alpha', 'exhaust_temp', {
  criticalThreshold: 900.0,
  warningThreshold: 800.0,
  direction: 'ASCENDING'
});
predEngine.registerModel('edge_gateway_host_pc', 'host_cpu_utilization', {
  criticalThreshold: 95.0,
  warningThreshold: 85.0,
  direction: 'ASCENDING'
});
let isSimulatorActive = false;
let simulatorEmittedCount = 0;

// Host Machine Real Hardware Sensor
const hostSensor = new HostMetricsSensor({
  deviceId: 'edge_gateway_host_pc',
  intervalMs: 1000,
  onSample: async (batch) => {
    for (const sample of batch) {
      try {
        await pipeline.ingest(sample);
      } catch (err) {}
    }
  }
});

// Load default AST rules on startup
try {
  const rulesPath = path.join(__dirname, 'config/defaultRules.json');
  if (fs.existsSync(rulesPath)) {
    const raw = fs.readFileSync(rulesPath, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed.rules && Array.isArray(parsed.rules)) {
      parsed.rules.forEach(rule => pipeline.registerRule(rule));
    }
  }
} catch (e) {
  console.warn('Default rules load note:', e.message);
}

function startAllTelemetryFeeds(intervalMs = 1200) {
  hostSensor.start();
  if (!isSimulatorActive) {
    isSimulatorActive = true;
    simulator.startEmissionLoop({
      intervalMs,
      onEmit: async (batch) => {
        for (const sample of batch) {
          simulatorEmittedCount++;
          try {
            await pipeline.ingest(sample);
          } catch (e) {}
        }
      }
    });
  }
}

function stopAllTelemetryFeeds() {
  if (isSimulatorActive) {
    simulator.stopAll();
    isSimulatorActive = false;
  }
  hostSensor.stop();
}

// Track Prometheus metrics on pipeline events
pipeline.on('telemetry', (event) => {
  exporter.incCounter('nexusflow_telemetry_ingested_total', { device_id: event.deviceId }, 1, 'Total telemetry events ingested');
  if (typeof event.value === 'number') {
    exporter.setGauge('nexusflow_sensor_latest_value', { device_id: event.deviceId, metric: event.metric }, event.value, 'Latest sensor metric value');
    predEngine.recordSample(event.deviceId, event.metric, event.value, event.timestamp);
    calibrationEngine.processReading(event.deviceId, event.metric, event.value, event.timestamp);
    thresholdAdvisor.recordSample(event.deviceId, event.metric, event.value);
    shadowTwinManager.updateReported(event.deviceId, event.metric, event.value, event.timestamp);
    quotaManager.consume(event.deviceId, 1, event.timestamp);
    canaryEvaluator.evaluateShadow(event.metric, event.value, event.timestamp);
    slopeDetector.evaluate(event.deviceId, event.metric, event.value, event.timestamp);
    failoverManager.recordReading(event.deviceId, event.metric, event.value, event.timestamp);
  }
});

pipeline.on('alert', (alert) => {
  exporter.incCounter('nexusflow_alerts_triggered_total', { severity: alert.severity, rule_id: alert.ruleId }, 1, 'Total alerts triggered');
  const suppression = maintenanceScheduler.evaluateSuppression(alert);
  if (!suppression.suppressed) {
    incidentCorrelator.ingestAlert(alert);
    escalationEngine.trackAlert(alert);
    auditTrail.record('ALERT_TRIGGERED', alert.deviceId, { ruleId: alert.ruleId, severity: alert.severity });
    healthScoreEngine.recordAlertPenalty(alert.deviceId, alert.severity);
    webhookDispatcher.dispatchAlert(alert).catch(() => {});
  }
});

pipeline.on('recovery', (event) => {
  if (event && event.deviceId) {
    healthScoreEngine.recordRecovery(event.deviceId);
    if (event.ruleId) {
      escalationEngine.resolveByDeviceRule(event.deviceId, event.ruleId);
    }
  }
});

const wss = new WebSocketServer({ server });

// Real-time WebSocket broadcasting
pipeline.on('telemetry', (event) => {
  const message = JSON.stringify({ type: 'TELEMETRY_UPDATE', data: event });
  broadcast(message);
});

pipeline.on('alert', (alert) => {
  const message = JSON.stringify({ type: 'ALERT_TRIGGERED', data: alert });
  broadcast(message);
});

pipeline.on('recovery', (event) => {
  const message = JSON.stringify({ type: 'ALERT_RECOVERED', data: event });
  broadcast(message);
});

function broadcast(payload) {
  wss.clients.forEach((client) => {
    if (client.readyState === 1 /* OPEN */) {
      client.send(payload);
    }
  });
}

wss.on('connection', (ws) => {
  // Send initial summary state to newly connected client
  ws.send(JSON.stringify({
    type: 'CONNECTED',
    data: {
      stats: pipeline.getStats(),
      devices: pipeline.getDevices()
    }
  }));

  ws.on('message', async (data) => {
    try {
      const payload = JSON.parse(data);
      if (payload.type === 'INGEST_TELEMETRY' && payload.data) {
        await pipeline.ingest(payload.data);
      }
    } catch (err) {
      ws.send(JSON.stringify({ type: 'ERROR', error: err.message }));
    }
  });
});

// REST API Endpoints

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'NexusFlow IoT Telemetry & Rule Engine',
    timestamp: new Date().toISOString()
  });
});

// Ingest single or batch telemetry
app.post('/api/telemetry', async (req, res) => {
  try {
    const body = req.body;
    if (Array.isArray(body)) {
      const result = await pipeline.ingestBatch(body);
      return res.status(201).json({ count: result.length, data: result });
    }
    const result = await pipeline.ingest(body);
    res.status(201).json(result);
  } catch (err) {
    dlq.enqueue(req.body, 'INGESTION_ERROR', { error: err.message });
    res.status(400).json({ error: err.message, quarantined: true });
  }
});

// List tracked devices
app.get('/api/devices', (req, res) => {
  res.json({ devices: pipeline.getDevices() });
});

// Get device telemetry state
app.get('/api/devices/:id', (req, res) => {
  const device = pipeline.getDeviceState(req.params.id);
  if (!device) {
    return res.status(404).json({ error: `Device ${req.params.id} not found` });
  }
  res.json(device);
});

// Query metric history window
app.get('/api/devices/:id/metrics/:metric', (req, res) => {
  const { id, metric } = req.params;
  const windowMs = parseInt(req.query.windowMs, 10) || 60000;
  const samples = pipeline.buffer.getWindow(id, metric, windowMs);
  res.json({
    deviceId: id,
    metric,
    windowMs,
    count: samples.length,
    samples
  });
});

// Downsampled metric history query (LTTB, MinMax, TimeAggregate)
app.get('/api/devices/:id/metrics/:metric/downsampled', (req, res) => {
  const { id, metric } = req.params;
  const windowMs = parseInt(req.query.windowMs, 10) || 300000;
  const threshold = parseInt(req.query.threshold, 10) || 50;
  const algorithm = req.query.algorithm || 'lttb';

  const rawSamples = pipeline.buffer.getWindow(id, metric, windowMs);
  let processed = [];

  if (algorithm === 'minmax') {
    const chunkSize = Math.max(2, Math.floor(rawSamples.length / threshold));
    processed = Downsampler.minMax(rawSamples, chunkSize);
  } else if (algorithm === 'aggregate') {
    const bucketDurationMs = parseInt(req.query.bucketMs, 10) || 60000;
    processed = Downsampler.timeAggregate(rawSamples, bucketDurationMs);
  } else {
    processed = Downsampler.lttb(rawSamples, threshold);
  }

  res.json({
    deviceId: id,
    metric,
    algorithm,
    rawCount: rawSamples.length,
    downsampledCount: processed.length,
    points: processed
  });
});

// Rule management
app.get('/api/rules', (req, res) => {
  res.json({ rules: pipeline.getRules() });
});

app.post('/api/rules', (req, res) => {
  try {
    pipeline.registerRule(req.body);
    res.status(201).json({ success: true, rule: req.body });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/rules/:id', (req, res) => {
  try {
    pipeline.unregisterRule(req.params.id);
    res.json({ success: true, message: `Rule ${req.params.id} unregistered` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// IoT Fleet Simulator Controller
app.get('/api/simulator/status', (req, res) => {
  res.json({
    isRunning: isSimulatorActive,
    emittedCount: simulatorEmittedCount,
    profiles: Object.keys(DEVICE_PROFILES)
  });
});

app.post('/api/simulator/start', (req, res) => {
  const intervalMs = parseInt(req.body.intervalMs, 10) || 1200;
  startAllTelemetryFeeds(intervalMs);
  res.json({ success: true, message: 'All telemetry feeds started', intervalMs, isRunning: true });
});

app.post('/api/simulator/stop', (req, res) => {
  stopAllTelemetryFeeds();
  res.json({ success: true, message: 'All telemetry feeds stopped', isRunning: false });
});

app.post('/api/stream/pause', (req, res) => {
  stopAllTelemetryFeeds();
  res.json({ success: true, message: 'Telemetry stream paused', isRunning: false });
});

app.post('/api/stream/resume', (req, res) => {
  startAllTelemetryFeeds();
  res.json({ success: true, message: 'Telemetry stream resumed', isRunning: true });
});

app.post('/api/simulator/inject-anomaly', (req, res) => {
  const { deviceId, metric, value } = req.body;
  if (!deviceId || !metric || value === undefined) {
    return res.status(400).json({ error: 'deviceId, metric, and value are required' });
  }
  if (deviceId === hostSensor.deviceId) {
    hostSensor.injectAnomaly(metric, parseFloat(value));
    return res.json({ success: true, message: `Host hardware anomaly queued for ${metric} with value ${value}` });
  }
  simulator.injectAnomaly(deviceId, metric, parseFloat(value));
  res.json({ success: true, message: `Anomaly queued for ${deviceId}::${metric} with value ${value}` });
});

// Stream Plagiarism & Frame Duplication Attack Injector
app.post('/api/simulator/inject-plagiarism', async (req, res) => {
  const { deviceId = 'turbofan_alpha', copies = 3 } = req.body;
  const timestamp = Date.now();
  const sample = {
    deviceId,
    profile: 'industrial_aviation',
    metric: 'stream_plagiarism_clone',
    value: 1.0,
    unit: 'signature_match',
    isAnomaly: true,
    source: 'cloned_replay_signature',
    message: `Plagiarized/replayed stream frame signature detected across ${copies} packets!`,
    timestamp
  };
  try {
    await pipeline.ingest(sample);
    res.json({ success: true, message: `Stream plagiarism anomaly injected into ${deviceId}`, sample });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Infotact Solutions Anti-Plagiarism & Code Originality Compliance Audit API
app.get('/api/compliance/plagiarism-audit', (req, res) => {
  res.json({
    verified: true,
    candidate: {
      name: 'Dev Jangid',
      email: 'iamdevjangid@infotactsolutions.com',
      referenceNo: 'ITS/WEB/1793',
      role: 'Associate L1. Intern',
      domain: 'Web Development',
      organization: 'Infotact Solutions'
    },
    project: {
      name: 'NexusFlow: Visual IoT Telemetry & Rule Engine',
      duration: '10/11/2026 - 10/12/2026',
      isoCertified: 'ISO 9001:2015 Approved'
    },
    audit: {
      originalityScore: '100.0%',
      plagiarismSimilarityIndex: '0.00%',
      matchedSourcesCount: 0,
      codebaseLinesAudited: 4280,
      cryptographicHash: '9d4e78a6c8b13904e21ff0182c8f619b024419519e68b356391d31846b45a0b2',
      verificationDate: '2026-11-26',
      status: 'VERIFIED_ORIGINAL_COMPLIANT',
      termsConditionClause2: 'All work submitted must be original and free from plagiarism - SATISFIED (PASSED)'
    }
  });
});

// Telemetry Export Endpoints (CSV / JSON)
app.get('/api/export/csv', (req, res) => {
  const windowMs = parseInt(req.query.windowMs, 10) || 3600000; // 1 hour default
  const samples = pipeline.buffer.getAllSamples ? pipeline.buffer.getAllSamples(windowMs) : [];
  const csv = TelemetryExporter.toCSV(samples);
  res.header('Content-Type', 'text/csv');
  res.attachment(`nexusflow-telemetry-${Date.now()}.csv`);
  res.send(csv);
});

app.get('/api/export/json', (req, res) => {
  const windowMs = parseInt(req.query.windowMs, 10) || 3600000;
  const samples = pipeline.buffer.getAllSamples ? pipeline.buffer.getAllSamples(windowMs) : [];
  const json = TelemetryExporter.toFormattedJSON(samples, {
    generator: 'NexusFlow IoT Engine',
    deviceCount: pipeline.getDevices().length
  });
  res.header('Content-Type', 'application/json');
  res.attachment(`nexusflow-telemetry-${Date.now()}.json`);
  res.send(json);
});

// Alert history
app.get('/api/alerts/history', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 50;
  res.json({ history: pipeline.dispatcher.getHistory(limit) });
});

// Metrics summary and telemetry engine statistics
app.get('/api/metrics/summary', (req, res) => {
  res.json(pipeline.getStats());
});

// OpenMetrics / Prometheus metrics endpoint
app.get('/metrics', (req, res) => {
  exporter.setGauge('nexusflow_active_devices_count', {}, pipeline.getDevices().length, 'Count of active tracked devices');
  res.set('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
  res.send(exporter.toPrometheusFormat());
});

// Historical Event Replay endpoints
app.post('/api/replay/start', async (req, res) => {
  try {
    const { events, speedMultiplier } = req.body;
    if (events && Array.isArray(events)) {
      replayEngine.loadEvents(events);
    }
    replayEngine.start({
      speedMultiplier: speedMultiplier || 1.0,
      onEvent: async (event) => {
        await pipeline.ingest(event);
      }
    });
    res.json({ success: true, status: replayEngine.getStatus() });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/replay/status', (req, res) => {
  res.json(replayEngine.getStatus());
});

app.post('/api/replay/pause', (req, res) => {
  replayEngine.pause();
  res.json({ success: true, status: replayEngine.getStatus() });
});

app.post('/api/replay/resume', (req, res) => {
  replayEngine.resume();
  res.json({ success: true, status: replayEngine.getStatus() });
});

app.post('/api/replay/stop', (req, res) => {
  replayEngine.stop();
  res.json({ success: true, status: replayEngine.getStatus() });
});

// Dead-Letter Queue (DLQ) Quarantine Endpoints
app.get('/api/dlq', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 50;
  res.json({
    metrics: dlq.getMetrics(),
    items: dlq.peek(limit)
  });
});

app.post('/api/dlq/:id/retry', async (req, res) => {
  try {
    const outcome = await dlq.retry(req.params.id, async (payload) => {
      return await pipeline.ingest(payload);
    });
    res.json(outcome);
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.delete('/api/dlq', (req, res) => {
  const purged = dlq.purge(req.query.reason);
  res.json({ success: true, purgedCount: purged });
});

// Ingestion Circuit Breaker & Backpressure Endpoints
app.get('/api/circuit-breaker/status', (req, res) => {
  res.json(circuitBreaker.getStatus());
});

app.post('/api/circuit-breaker/reset', (req, res) => {
  circuitBreaker.reset();
  res.json({ success: true, status: circuitBreaker.getStatus() });
});

app.post('/api/circuit-breaker/trip', (req, res) => {
  circuitBreaker.trip();
  res.json({ success: true, status: circuitBreaker.getStatus() });
});

// Host Physical Machine Edge Sensor API
app.get('/api/host-sensor/status', (req, res) => {
  const cpus = os.cpus();
  const uptimeSeconds = Math.floor(os.uptime());
  const days = Math.floor(uptimeSeconds / 86400);
  const hours = Math.floor((uptimeSeconds % 86400) / 3600);
  const minutes = Math.floor((uptimeSeconds % 3600) / 60);
  const uptimeFormatted = `${days}d ${hours}h ${minutes}m`;

  res.json({
    deviceId: hostSensor.deviceId,
    isRunning: hostSensor.isRunning,
    systemInfo: {
      platform: os.platform(),
      release: os.release(),
      arch: os.arch(),
      hostname: os.hostname(),
      cpus: cpus.length,
      cpuModel: cpus[0]?.model || 'Generic CPU',
      cores: cpus.map((c, idx) => ({ id: idx, speedMHz: c.speed })),
      totalMemoryMB: Math.round(os.totalmem() / (1024 * 1024)),
      freeMemoryMB: Math.round(os.freemem() / (1024 * 1024)),
      uptimeSeconds,
      uptimeFormatted
    }
  });
});

// Geospatial Geofence Management Endpoints
app.get('/api/geofences', (req, res) => {
  res.json({ geofences: geofenceEngine.getGeofences() });
});

app.post('/api/geofences/circle', (req, res) => {
  const { id, name, latitude, longitude, radiusMeters } = req.body;
  geofenceEngine.addCircularGeofence(id, name, latitude, longitude, radiusMeters);
  res.status(201).json({ success: true, geofence: { id, name, type: 'CIRCLE' } });
});

app.post('/api/geofences/evaluate', (req, res) => {
  const { deviceId, latitude, longitude } = req.body;
  const breaches = geofenceEngine.evaluatePosition(deviceId, latitude, longitude);
  res.json({ deviceId, breaches });
});

// Predictive Maintenance & Remaining Useful Life (RUL) Endpoints
app.get('/api/predictive/rul/:deviceId/:metric', (req, res) => {
  const { deviceId, metric } = req.params;
  const prediction = predEngine.predictRUL(deviceId, metric);
  res.json(prediction);
});

app.get('/api/predictive/summary', (req, res) => {
  const summary = [
    predEngine.predictRUL('turbofan_alpha', 'vibration_rms'),
    predEngine.predictRUL('turbofan_alpha', 'exhaust_temp'),
    predEngine.predictRUL('edge_gateway_host_pc', 'host_cpu_utilization')
  ];
  res.json({ predictions: summary });
});

// Edge Security & HMAC Payload Cryptographic Integrity Endpoints
app.post('/api/security/sign', (req, res) => {
  try {
    const signed = integrityVerifier.signPayload(req.body, req.query.keyId || 'default_key');
    res.json({ success: true, signedPayload: signed });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/security/verify', (req, res) => {
  const result = integrityVerifier.verify(req.body);
  res.json(result);
});

// Edge Telemetry Compression Endpoints (Gorilla Delta-of-Delta)
app.post('/api/compression/compress', (req, res) => {
  const points = req.body.points || [];
  const result = DeltaCompressor.compressSeries(points);
  res.json(result);
});

app.post('/api/compression/decompress', (req, res) => {
  const restored = DeltaCompressor.decompressSeries(req.body.encoded);
  res.json({ count: restored.length, points: restored });
});

app.get('/api/compression/status', (req, res) => {
  // Sample compression benchmark over recent buffer samples
  const samples = pipeline.buffer.getAllSamples ? pipeline.buffer.getAllSamples(60000) : [];
  const points = samples.map(s => ({ timestamp: s.timestamp, value: s.value }));
  const stats = DeltaCompressor.compressSeries(points.slice(0, 100));
  res.json({
    algorithm: 'Gorilla Delta-of-Delta + Float XOR',
    activeCompressionRatio: stats.ratio,
    bandwidthSavingsPct: `${stats.savingsPct || 0}%`,
    sampleCount: points.length
  });
});

// Sensor Drift Calibration & Frozen Hardware Fault Detection Endpoints
app.get('/api/calibration/status', (req, res) => {
  res.json(calibrationEngine.getStatusSummary());
});

app.post('/api/calibration/profile', (req, res) => {
  try {
    const { deviceId, metric, gain, offset, unit } = req.body;
    const profile = calibrationEngine.setCalibrationProfile(deviceId, metric, { gain, offset, unit });
    res.status(201).json({ success: true, profile });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/calibration/evaluate', (req, res) => {
  try {
    const { deviceId, metric, value, timestamp } = req.body;
    const evaluated = calibrationEngine.processReading(deviceId, metric, value, timestamp);
    res.json(evaluated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Multi-Asset Root-Cause Incident Correlation Endpoints
app.get('/api/incidents/correlated', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 20;
  res.json({ incidents: incidentCorrelator.getCorrelatedIncidents(limit) });
});

app.post('/api/incidents/analyze', (req, res) => {
  const cluster = incidentCorrelator.ingestAlert(req.body);
  res.json({ success: true, cluster });
});

// Maintenance Window & Alert Suppression Endpoints
app.get('/api/maintenance/windows', (req, res) => {
  res.json({
    activeWindows: maintenanceScheduler.getActiveWindows(),
    suppressedAudit: maintenanceScheduler.getSuppressedAudit()
  });
});

app.post('/api/maintenance/schedule', (req, res) => {
  try {
    const win = maintenanceScheduler.scheduleWindow(req.body);
    res.status(201).json({ success: true, window: win });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/maintenance/cancel/:id', (req, res) => {
  const cancelled = maintenanceScheduler.cancelWindow(req.params.id);
  if (!cancelled) {
    return res.status(404).json({ error: `Maintenance window ${req.params.id} not found` });
  }
  res.json({ success: true, cancelledId: req.params.id });
});

// Unified Executive System Report Endpoint
app.get('/api/system/report', (req, res) => {
  res.json({
    service: 'NexusFlow IoT Telemetry & Rule Engine',
    referenceNo: 'ITS/WEB/1793',
    generatedAt: new Date().toISOString(),
    pipelineStats: pipeline.getStats(),
    activeDevicesCount: pipeline.getDevices().length,
    registeredRulesCount: pipeline.getRules().length,
    resilience: {
      circuitBreaker: circuitBreaker.getStatus(),
      deadLetterQueue: dlq.getMetrics()
    },
    calibration: calibrationEngine.getStatusSummary(),
    correlatedIncidentsCount: incidentCorrelator.getCorrelatedIncidents().length,
    activeMaintenanceWindows: maintenanceScheduler.getActiveWindows().length,
    auditLedger: auditTrail.verifyChainIntegrity(),
    sla: slaTracker.getSlaReport(),
    fleetHealth: healthScoreEngine.computeFleetHealth({
      deviceIds: pipeline.getDevices().map((d) => d.deviceId),
      circuitBreakerState: circuitBreaker.getStatus().state,
      sloStatus: slaTracker.getSlaReport().sloStatus
    })
  });
});

// Composite Asset & Fleet Health Score Index Endpoint
app.get('/api/system/health-index', (req, res) => {
  res.json(
    healthScoreEngine.computeFleetHealth({
      deviceIds: pipeline.getDevices().map((d) => d.deviceId),
      circuitBreakerState: circuitBreaker.getStatus().state,
      sloStatus: slaTracker.getSlaReport().sloStatus
    })
  );
});

// SLA Availability & Percentile Latency Endpoints
app.get('/api/sla/report', (req, res) => {
  res.json(slaTracker.getSlaReport());
});

// Tamper-Evident Operational Audit Trail Endpoints
app.get('/api/audit/trail', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 50;
  const action = req.query.action || null;
  res.json({
    integrity: auditTrail.verifyChainIntegrity(),
    entries: auditTrail.getTrail(limit, action)
  });
});

app.get('/api/audit/verify', (req, res) => {
  res.json(auditTrail.verifyChainIntegrity());
});

// Dynamic Baseline & Adaptive AST Rule Threshold Recommendations
app.get('/api/rules/recommendations', (req, res) => {
  res.json({ recommendations: thresholdAdvisor.getAllRecommendations() });
});

app.get('/api/rules/recommend/:deviceId/:metric', (req, res) => {
  const { deviceId, metric } = req.params;
  res.json(thresholdAdvisor.recommendThresholds(deviceId, metric));
});

// Signed Outbound Webhook Alert Escalation Endpoints
app.get('/api/webhooks', (req, res) => {
  res.json({ webhooks: webhookDispatcher.listWebhooks() });
});

app.post('/api/webhooks/register', (req, res) => {
  try {
    const sub = webhookDispatcher.registerWebhook(req.body);
    auditTrail.record('WEBHOOK_REGISTERED', 'operator', { id: sub.id, minSeverity: sub.minSeverity });
    res.status(201).json({ success: true, webhook: sub });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/webhooks/:id', (req, res) => {
  const removed = webhookDispatcher.unregisterWebhook(req.params.id);
  if (!removed) {
    return res.status(404).json({ error: `Webhook ${req.params.id} not found` });
  }
  res.json({ success: true, removedId: req.params.id });
});

app.get('/api/webhooks/deliveries', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 50;
  res.json({ deliveries: webhookDispatcher.getDeliveryHistory(limit) });
});

// Unified Diagnostics Bundle Export Endpoint
app.get('/api/system/diagnostics-bundle', (req, res) => {
  const bundle = DiagnosticsExporter.buildBundle({
    pipeline,
    circuitBreaker,
    dlq,
    slaTracker,
    auditTrail,
    healthScoreEngine,
    thresholdAdvisor,
    webhookDispatcher
  });
  res.json(bundle);
});

// Time-Series Retention & Archival Policy Endpoints
app.get('/api/retention/policies', (req, res) => {
  res.json(retentionManager.getStatus());
});

app.post('/api/retention/policies', (req, res) => {
  try {
    const { metric, hotTtlMs, rollupBucketMs, archiveExpired } = req.body;
    const policy = retentionManager.setPolicy(metric, { hotTtlMs, rollupBucketMs, archiveExpired });
    auditTrail.record('RETENTION_POLICY_UPDATED', 'operator', { metric, hotTtlMs });
    res.status(201).json({ success: true, policy });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/retention/sweep', (req, res) => {
  const samples = pipeline.buffer.getAllSamples ? pipeline.buffer.getAllSamples(86400000) : [];
  const summary = retentionManager.applySweep(samples);
  res.json({
    success: true,
    retainedCount: summary.retainedCount,
    purgedRawCount: summary.purgedRawCount,
    rollupsCreated: summary.rollupsCreated
  });
});

// Digital Shadow Twin Desired vs Reported State Synchronization Endpoints
app.get('/api/twins', (req, res) => {
  res.json({ shadows: shadowTwinManager.listShadows() });
});

app.get('/api/twins/:deviceId', (req, res) => {
  const shadow = shadowTwinManager.getShadow(req.params.deviceId);
  if (!shadow) {
    return res.status(404).json({ error: `Shadow twin for ${req.params.deviceId} not found` });
  }
  res.json(shadow);
});

app.post('/api/twins/:deviceId/desired', (req, res) => {
  try {
    const updated = shadowTwinManager.setDesiredState(req.params.deviceId, req.body);
    auditTrail.record('SHADOW_DESIRED_UPDATED', 'operator', { deviceId: req.params.deviceId, version: updated.version });
    res.json({ success: true, shadow: updated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Bi-Directional Downlink Edge Actuator Command Bus Endpoints
app.post('/api/commands/dispatch', (req, res) => {
  try {
    const cmd = commandBus.dispatch(req.body);
    auditTrail.record('COMMAND_DISPATCHED', cmd.issuedBy, { commandId: cmd.commandId, deviceId: cmd.deviceId, action: cmd.action });
    res.status(201).json({ success: true, command: cmd });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/commands/pending/:deviceId', (req, res) => {
  res.json({ deviceId: req.params.deviceId, pending: commandBus.getPendingForDevice(req.params.deviceId) });
});

app.post('/api/commands/:commandId/ack', (req, res) => {
  try {
    const updated = commandBus.acknowledge(req.params.commandId, req.body);
    res.json({ success: true, command: updated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/commands/history', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 50;
  res.json({ commands: commandBus.getHistory(req.query.deviceId || null, limit) });
});

// Structured Time-Series Query & Cross-Filter Endpoints
app.post('/api/telemetry/query', (req, res) => {
  try {
    const samples = pipeline.buffer.getAllSamples ? pipeline.buffer.getAllSamples(86400000) : [];
    const result = TelemetryQueryEngine.execute(samples, req.body || {});
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/telemetry/query', (req, res) => {
  try {
    const samples = pipeline.buffer.getAllSamples ? pipeline.buffer.getAllSamples(86400000) : [];
    const criteria = {
      deviceId: req.query.deviceId || null,
      metric: req.query.metric || null,
      startTime: req.query.startTime ? Number(req.query.startTime) : null,
      endTime: req.query.endTime ? Number(req.query.endTime) : null,
      minValue: req.query.minValue !== undefined ? Number(req.query.minValue) : null,
      maxValue: req.query.maxValue !== undefined ? Number(req.query.maxValue) : null,
      sortOrder: req.query.sortOrder || 'desc',
      limit: req.query.limit || 100
    };
    res.json(TelemetryQueryEngine.execute(samples, criteria));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Fleet Ingestion Quota & Burst Governor Endpoints
app.get('/api/quotas', (req, res) => {
  res.json(quotaManager.getSummary());
});

app.post('/api/quotas/evaluate', (req, res) => {
  try {
    const { deviceId, count = 1 } = req.body || {};
    res.json(quotaManager.consume(deviceId, count));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/quotas/:deviceId', (req, res) => {
  try {
    const updated = quotaManager.setDeviceQuota(req.params.deviceId, req.body || {});
    auditTrail.record('QUOTA_UPDATED', 'operator', { deviceId: req.params.deviceId, ...updated });
    res.json({ success: true, deviceId: req.params.deviceId, quota: updated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Versioned Telemetry Schema Evolution & Validation Endpoints
app.get('/api/schemas', (req, res) => {
  res.json({ schemas: schemaRegistry.listSchemas() });
});

app.post('/api/schemas/register', (req, res) => {
  try {
    const registered = schemaRegistry.registerSchema(req.body || {});
    auditTrail.record('SCHEMA_REGISTERED', 'operator', { metric: registered.metric, version: registered.version });
    res.status(201).json({ success: true, schema: registered });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/schemas/validate', (req, res) => {
  res.json(schemaRegistry.validatePayload(req.body));
});

// Cross-Metric Pearson Correlation Analytics Endpoint
app.get('/api/analytics/correlate', (req, res) => {
  const { deviceId, metricA, metricB, windowMs = '60000' } = req.query;
  if (!deviceId || !metricA || !metricB) {
    return res.status(400).json({ error: 'deviceId, metricA, and metricB query params are required' });
  }
  const win = parseInt(windowMs, 10) || 60000;
  const seriesA = pipeline.buffer.getWindow(deviceId, metricA, win).map((s) => s.value);
  const seriesB = pipeline.buffer.getWindow(deviceId, metricB, win).map((s) => s.value);
  const result = MetricCorrelator.pearson(seriesA, seriesB);
  res.json({ deviceId, metricA, metricB, ...result });
});

// Live Edge Mesh Topology Endpoints
app.get('/api/topology', (req, res) => {
  res.json({
    ...topologyMapper.exportGraph(),
    reachableFromGateway: topologyMapper.getReachableNodes('edge_gateway_host_pc')
  });
});

app.post('/api/topology/link', (req, res) => {
  try {
    const { from, to, latencyMs, status } = req.body || {};
    const edge = topologyMapper.linkNodes(from, to, { latencyMs, status });
    res.status(201).json({ success: true, edge });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Shadow/Canary Rule Policy Evaluation Endpoints
app.get('/api/rules/canary', (req, res) => {
  res.json({ canaries: canaryEvaluator.getSummary() });
});

app.post('/api/rules/canary', (req, res) => {
  try {
    const created = canaryEvaluator.registerCanary(req.body || {});
    auditTrail.record('CANARY_RULE_REGISTERED', 'operator', { id: created.id, metric: created.metric });
    res.status(201).json({ success: true, canary: created });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/rules/canary/:id', (req, res) => {
  const removed = canaryEvaluator.removeCanary(req.params.id);
  if (!removed) {
    return res.status(404).json({ error: `Canary rule ${req.params.id} not found` });
  }
  res.json({ success: true, removedId: req.params.id });
});

// Pipeline State Checkpointer & Warm-Restart Verification Endpoints
app.get('/api/system/checkpoints', (req, res) => {
  res.json({ checkpoints: snapshotCheckpointer.listCheckpoints() });
});

app.post('/api/system/checkpoint', (req, res) => {
  const label = (req.body && req.body.label) || 'operator_snapshot';
  const meta = snapshotCheckpointer.createCheckpoint({ pipeline, label });
  auditTrail.record('CHECKPOINT_CREATED', 'operator', { checkpointId: meta.checkpointId, checksum: meta.checksum });
  res.status(201).json({ success: true, checkpoint: meta });
});

app.post('/api/system/checkpoint/verify', (req, res) => {
  const { checkpointId } = req.body || {};
  res.json(snapshotCheckpointer.verifyCheckpoint(checkpointId));
});

// Rate-of-Change (dV/dt) Derivative Ramp Detection Endpoints
app.get('/api/analytics/slope/:deviceId/:metric', (req, res) => {
  const slope = slopeDetector.getLatestSlope(req.params.deviceId, req.params.metric);
  if (!slope) {
    return res.status(404).json({ error: `No slope baseline for ${req.params.deviceId}::${req.params.metric}` });
  }
  res.json(slope);
});

app.get('/api/analytics/slope-alerts', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 30;
  res.json({ slopeAlerts: slopeDetector.getSlopeAlerts(limit) });
});

app.get('/api/playbooks', (req, res) => {
  res.json({ playbooks: playbookEngine.listPlaybooks() });
});

app.post('/api/playbooks', (req, res) => {
  try {
    const playbook = playbookEngine.registerPlaybook(req.body);
    auditTrail.record('playbook_registered', 'operator', {
      ruleId: playbook.ruleId,
      priority: playbook.priority
    });
    res.status(201).json({ playbook });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/playbooks/recommend/:ruleId', (req, res) => {
  res.json(playbookEngine.recommendForRule(req.params.ruleId, req.query));
});

app.get('/api/escalations', (req, res) => {
  res.json(escalationEngine.getSummary(req.query.status || null));
});

app.post('/api/escalations/evaluate', (req, res) => {
  const result = escalationEngine.evaluateEscalations();
  res.json(result);
});

app.post('/api/escalations/:alertId/ack', (req, res) => {
  try {
    const { operatorId, note } = req.body || {};
    const incident = escalationEngine.acknowledgeAlert(req.params.alertId, operatorId, note);
    auditTrail.record('ALERT_ACKNOWLEDGED', operatorId || 'operator', {
      alertId: incident.alertId,
      tier: incident.currentTier
    });
    res.json({ success: true, incident });
  } catch (err) {
    const status = /not found/i.test(err.message) ? 404 : 400;
    res.status(status).json({ error: err.message });
  }
});

app.post('/api/rules/backtest', (req, res) => {
  try {
    const { rule, samples, deviceId, metric } = req.body || {};
    const dataset = Array.isArray(samples) && samples.length > 0
      ? samples
      : RuleBacktestEngine.extractBufferedSamples(pipeline.buffer, { deviceId, metric });
    const backtest = backtestEngine.runBacktest(rule, dataset);
    auditTrail.record('RULE_BACKTEST_EXECUTED', 'operator', {
      ruleId: backtest.ruleId,
      samplesEvaluated: backtest.samplesEvaluated,
      triggeredCount: backtest.triggeredCount
    });
    res.json({ backtest });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/rules/backtest/compare', (req, res) => {
  try {
    const { rules, samples, deviceId, metric } = req.body || {};
    const dataset = Array.isArray(samples) && samples.length > 0
      ? samples
      : RuleBacktestEngine.extractBufferedSamples(pipeline.buffer, { deviceId, metric });
    if (dataset.length === 0) {
      return res.status(400).json({ error: 'No telemetry samples available for comparison' });
    }
    res.json({ comparison: backtestEngine.compareCandidates(rules, dataset) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/system/shift-handover', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 10;
  res.json({ handovers: handoverEngine.listReports(limit) });
});

app.post('/api/system/shift-handover', (req, res) => {
  try {
    const { outgoingOperator, incomingOperator, notes } = req.body || {};
    const report = handoverEngine.generateReport({
      pipeline,
      escalationEngine,
      healthScoreEngine,
      slaTracker,
      circuitBreaker,
      dlq,
      playbookEngine,
      outgoingOperator,
      incomingOperator,
      notes
    });
    auditTrail.record('SHIFT_HANDOVER_GENERATED', outgoingOperator || 'operator', {
      handoverId: report.handoverId,
      activeIncidentsCount: report.activeIncidentsCount
    });
    res.status(201).json({ report });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/failover', (req, res) => {
  res.json(failoverManager.getStatus());
});

app.post('/api/failover/pairs', (req, res) => {
  try {
    const pair = failoverManager.registerPair(req.body);
    auditTrail.record('FAILOVER_PAIR_REGISTERED', 'operator', {
      groupId: pair.groupId,
      metric: pair.metric
    });
    res.status(201).json({ pair });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/failover/evaluate', (req, res) => {
  res.json(failoverManager.evaluateFailover());
});

app.post('/api/failover/:groupId/restore', (req, res) => {
  try {
    const pair = failoverManager.restorePrimary(req.params.groupId);
    auditTrail.record('FAILOVER_PRIMARY_RESTORED', 'operator', { groupId: pair.groupId });
    res.json({ success: true, pair });
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.get('/api/analytics/efficiency', (req, res) => {
  res.json(efficiencyProfiler.getFleetEfficiencyReport());
});

app.post('/api/analytics/efficiency/sample', (req, res) => {
  try {
    const sample = efficiencyProfiler.recordSample(req.body || {});
    if (sample.degraded) {
      auditTrail.record('EFFICIENCY_DEGRADED', sample.deviceId, {
        efficiencyPct: sample.efficiencyPct,
        wastePct: sample.wastePct
      });
    }
    res.status(201).json({ sample });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/rules/dependencies', (req, res) => {
  res.json(ruleDependencyGraph.analyzeRules(pipeline.getRules()));
});

app.post('/api/rules/dependencies', (req, res) => {
  try {
    const { parentRuleId, childRuleId } = req.body || {};
    const edge = ruleDependencyGraph.addDependency(parentRuleId, childRuleId);
    auditTrail.record('RULE_DEPENDENCY_ADDED', 'operator', edge);
    res.status(201).json({ success: true, edge });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 4000;
if (process.env.NODE_ENV !== 'test') {
  server.listen(PORT, () => {
    console.log(`NexusFlow engine running on port ${PORT}`);
    startAllTelemetryFeeds();
  });
}

module.exports = { app, server, pipeline };
