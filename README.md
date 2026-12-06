# NexusFlow: Visual IoT Telemetry & Rule Engine

> **Infotact Solutions Internship Project (`Ref: ITS/WEB/1793`)** — Real-time industrial IoT telemetry ingestion, signal conditioning, AST rule evaluation, Chaos Injection Studio, and live OS hardware observability platform.

---

## Core Capabilities
- **Physical Host Hardware Edge Sensor (`edge_gateway_host_pc`)**: Live OS kernel CPU core tick deltas, system RAM usage, per-core load bars (`C0–C3`), and Node.js RSS memory telemetry alongside multi-domain industrial physics streams (`turbofan_alpha`, `inverter_beta`, `cold_storage_gamma`).
- **60 FPS Telemetry Waveform Studio**: Quadratic Bezier spline interpolation, interactive crosshair HUD, 1D Kalman Filter denoised overlays, and synchronized Pause/Resume controls.
- **Fault Injection & Chaos Studio**: Always-visible 8-button chaos dock supporting host CPU/RAM saturation, turbofan vibration hazards, turbine EGT thermal spikes, cryogenic thaw breaches, grid frequency deviations, and stream replay/plagiarism tests.
- **AST Rule Evaluator (`ruleEvaluator.js`)**: Declarative threshold, composite boolean (`AND`/`OR`/`NOT`), and sliding-window aggregation rules (`avg`, `min`, `max`, `stddev`, `rate_of_change`) with hysteresis deadband damping and `ALERT -> RECOVERY` lifecycles.
- **Predictive Analytics & Correlation**:
  - **Predictive Maintenance (`predictiveMaintenance.js`)**: Ordinary Least Squares drift regression & Remaining Useful Life (`RUL`) forecasting.
  - **Incident Correlator (`incidentCorrelator.js`)**: Sliding-window alert clustering, noise suppression, and upstream root-cause promotion.
  - **Composite Health Score (`healthScoreEngine.js`)**: Normalized `0–100` device and fleet health index.
- **Signal Processing & Compression**:
  - **1D Discrete Kalman Filter & EMA (`noiseFilter.js`)**
  - **Welford $O(1)$ Variance, Z-Score & MAD Anomaly Detector (`anomalyDetector.js`)**
  - **LTTB & Min-Max Downsampler (`downsampler.js`)**
  - **Gorilla Delta-of-Delta Stream Compressor (`deltaCompressor.js`)**
- **Resilience, Security & Compliance**:
  - **Adaptive Circuit Breaker (`CLOSED`/`OPEN`/`HALF_OPEN`)** & **Dead-Letter Queue (DLQ)**
  - **HMAC-SHA256 Payload Integrity Verifier** with nonce anti-replay cache
  - **Affine Sensor Drift Calibration & Stuck-Sensor Detector**
  - **Maintenance Window Alert Suppression Scheduler**
  - **Tamper-Evident SHA-256 Hash-Chained Audit Ledger**
  - **SLA Availability & `p50`/`p95`/`p99` Latency Tracker**
  - **Built-in Anti-Plagiarism & ISO 9001:2015 Originality Audit Certificate**

---

## Project Structure
- `backend/engine/`: Core modular engines (`telemetryPipeline.js`, `ruleEvaluator.js`, `hostMetricsSensor.js`, `anomalyDetector.js`, `noiseFilter.js`, `downsampler.js`, `circuitBreaker.js`, `deadLetterQueue.js`, `eventReplay.js`, `geofenceEngine.js`, `predictiveMaintenance.js`, `payloadIntegrityVerifier.js`, `deltaCompressor.js`, `driftCalibrationEngine.js`, `incidentCorrelator.js`, `maintenanceScheduler.js`, `auditTrailLogger.js`, `slaTracker.js`, `healthScoreEngine.js`, `metricExporter.js`).
- `backend/simulator/`: Multi-asset bounded industrial physics fleet generator (`deviceSimulator.js`).
- `frontend/`: 60 FPS cyber-industrial cockpit UI (`index.html`, `style.css`, `app.js`).
- `docs/`: Architecture, mathematical specification (`TELEMETRY_SPECIFICATION.md`), Project Report (`PROJECT_REPORT.md`), Presentation Deck (`PRESENTATION_DECK.md`), and Compliance Audit Report (`COMPLIANCE_AUDIT_REPORT.md`).
- `tests/`: Comprehensive automated test suite (`node --test tests/*.test.js`).

---

## Key REST & Observability Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Engine liveness check |
| `POST` | `/api/telemetry` | Ingest single reading or batch telemetry array |
| `GET` | `/api/devices` | List registered IoT & host devices |
| `GET` | `/api/rules` / `POST` / `DELETE` | Manage declarative AST evaluation policies |
| `POST` | `/api/simulator/start` / `stop` | Synchronized start/pause across host & simulator feeds |
| `POST` | `/api/simulator/inject-anomaly` | Trigger real-time threshold breaches |
| `POST` | `/api/simulator/inject-plagiarism` | Simulate duplicate frame replay/plagiarism event |
| `GET` | `/api/compliance/plagiarism-audit` | Originality verification & ISO 9001:2015 JSON certificate |
| `GET` | `/api/predictive/summary` | RUL regression forecasts across critical assets |
| `GET` | `/api/incidents/correlated` | Clustered root-cause incident summaries |
| `GET` | `/api/calibration/status` | Active affine calibration profiles & stuck-sensor faults |
| `GET` | `/api/maintenance/windows` | Scheduled downtime windows & suppression audit |
| `GET` | `/api/audit/trail` / `/api/audit/verify` | Hash-chained operational audit ledger & verification |
| `GET` | `/api/sla/report` | Real-time `p50`/`p95`/`p99` latencies & SLO error budget |
| `GET` | `/api/system/health-index` | Composite `0–100` device and fleet health index |
| `GET` | `/api/system/report` | Consolidated executive diagnostics summary |
| `GET` | `/metrics` | Prometheus OpenMetrics text exposition |

---

## Quick Start & Testing

```bash
# Install dependencies & start server on http://localhost:4000
npm install
npm start

# Run automated unit & integration test suite
npm test
```
