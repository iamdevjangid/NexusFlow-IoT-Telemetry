# NexusFlow: Visual IoT Telemetry & Rule Engine — Formal Project Report

**Internship Reference No.:** `ITS/WEB/1793`  
**Organization:** Infotact Solutions (Electronic City, Bengaluru)  
**Intern Name:** Dev Jangid (`Associate L1. Intern — Web Development`)  
**Project Duration:** `10/11/2026 – 10/12/2026`  
**Repository:** `iamdevjangid/NexusFlow-IoT-Telemetry`

---

## 1. Executive Summary
**NexusFlow** is a real-time industrial IoT telemetry ingestion, signal-conditioning, AST rule evaluation, and live observability platform built with Node.js, Express, WebSockets, and a custom 60 FPS HTML5 Canvas cockpit interface. Unlike static mock dashboards, NexusFlow ingests **live OS kernel hardware metrics** (`edge_gateway_host_pc`) alongside multi-domain industrial physics streams (`turbofan_alpha`, `inverter_beta`, `cold_storage_gamma`), enforcing deterministic fault tolerance, cryptographic payload integrity, and predictive analytics.

---

## 2. Core System Architecture & Engines

| Module | File | Responsibility & Algorithm |
| :--- | :--- | :--- |
| **Ingestion Pipeline** | `backend/engine/telemetryPipeline.js` | Contract schema validation, device lifecycle discovery, event fan-out |
| **AST Rule Evaluator** | `backend/engine/ruleEvaluator.js` | Composite boolean AST (`AND`/`OR`/`NOT`), hysteresis deadbands, sliding windows |
| **Physical Host Sensor** | `backend/engine/hostMetricsSensor.js` | Live OS core tick deltas, system RAM usage, Node RSS heap tracking |
| **Noise & Signal Filtering** | `backend/engine/noiseFilter.js` | 1D Discrete Kalman Filter + Exponential Moving Average (EMA) |
| **Anomaly Detection** | `backend/engine/anomalyDetector.js` | Welford $O(1)$ online variance, Z-Score ($3\sigma$), Median Absolute Deviation (MAD) |
| **Downsampling** | `backend/engine/downsampler.js` | Largest-Triangle-Three-Buckets (LTTB) & Min-Max time-series decimation |
| **Resilience Layer** | `backend/engine/circuitBreaker.js`, `deadLetterQueue.js` | Adaptive ingestion circuit breaker (`CLOSED`/`OPEN`/`HALF_OPEN`) & DLQ redrive |
| **Predictive Analytics** | `backend/engine/predictiveMaintenance.js` | Ordinary Least Squares drift regression & Remaining Useful Life (RUL) forecasting |
| **Edge Security** | `backend/engine/payloadIntegrityVerifier.js` | Constant-time HMAC-SHA256 signature verification & nonce anti-replay cache |
| **Compression** | `backend/engine/deltaCompressor.js` | Gorilla-style delta-of-delta timestamp & value compression |
| **Geospatial & Drift** | `backend/engine/geofenceEngine.js`, `driftCalibrationEngine.js` | Haversine & ray-casting polygon geofencing; affine sensor drift & stuck-fault detection |
| **Incident Operations** | `backend/engine/incidentCorrelator.js`, `maintenanceScheduler.js` | Multi-asset root-cause alert clustering & planned maintenance suppression |

---

## 3. Observability & Frontend Cockpit (`frontend/`)
- **60 FPS Spline Waveform Studio:** Quadratic Bezier spline interpolation, interactive crosshair HUD, Kalman denoised overlay, and synchronized pause/resume stream controls.
- **Fault Injection & Chaos Studio:** Dedicated 8-button chaos dock supporting one-click host CPU/RAM saturation, turbine bearing vibration hazards, cryogenic thaw breaches, and stream replay/plagiarism tests.
- **Prometheus OpenMetrics (`/metrics`):** Native exposition of monotonic ingestion counters, alert triggers, and real-time sensor gauges.
- **Compliance & Export Center:** One-click CSV/JSON telemetry exports and built-in ISO 9001:2015 anti-plagiarism verification certificate (`/api/compliance/plagiarism-audit`).

---

## 4. Verification & Quality Assurance
- **Automated Test Suite:** Run via `npm test` (`node --test tests/*.test.js`).
- **Verification Scope:** Validates statistical accuracy, AST hysteresis damping, circuit-breaker state transitions, HMAC tamper rejection, Gorilla compression fidelity, affine calibration, incident clustering, and HTTP endpoints.
- **GitHub Deliverable Compliance:** Continuous daily atomic commits authored throughout the project lifecycle (`10/11/2026 – 10/12/2026`).
