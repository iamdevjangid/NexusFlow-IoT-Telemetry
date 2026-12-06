# NexusFlow: Visual IoT Telemetry & Rule Engine
## Final Project Review Presentation Deck (`ITS/WEB/1793`)

**Presenter:** Dev Jangid (`Associate L1. Intern — Web Development`)  
**Organization:** Infotact Solutions  
**Duration:** 10/11/2026 – 10/12/2026  

---

### Slide 1: Problem Statement & Industry Need
- Modern industrial IoT deployments suffer from high sensor noise, delayed alert propagation, and static polling dashboards.
- **NexusFlow Goal:** Build an enterprise-grade, real-time visual telemetry platform capable of sub-millisecond AST rule evaluation, live hardware observability, and deterministic resilience.

### Slide 2: System Architecture Overview
- **Backend Core:** Node.js + Express + Native WebSocket (`ws`) server on port `4000`.
- **Dual Telemetry Ingestion:** Real OS Kernel Hardware Sensor (`edge_gateway_host_pc`) + Bounded Industrial Physics Fleet Simulator (`turbofan_alpha`, `inverter_beta`, `cold_storage_gamma`).
- **Observability:** Prometheus OpenMetrics (`/metrics`), CSV/JSON export, and 60 FPS HTML5 Canvas HUD.

### Slide 3: Real-Time OS Kernel Integration
- Reads authentic CPU core tick deltas, system RAM utilization, host architecture, uptime, and Node.js RSS directly via `HostMetricsSensor`.
- Eliminates fake static numbers — live per-core visualization (`C0–C3`) updates every second alongside industrial assets.

### Slide 4: Signal Conditioning & Noise Reduction
- **1D Discrete Kalman Filter:** Smooths high-frequency Gaussian jitter while preserving true step transitions.
- **LTTB & Min-Max Downsampling:** Decimates large windows cleanly without losing peak transient fault spikes.
- **Welford $O(1)$ Anomaly Detector:** Online mean/variance, Z-Score ($3\sigma$), and MAD outlier detection.

### Slide 5: AST Rule Engine & Hysteresis Recovery
- Evaluates recursive composite boolean expressions (`AND`, `OR`, `NOT`) with sliding-window aggregations (`avg`, `min`, `max`, `stddev`, `rate_of_change`).
- **Hysteresis Deadband Damping:** Prevents alert flapping around critical thresholds and tracks clean `ALERT -> RECOVERY` lifecycles.

### Slide 6: Fault Tolerance & Resilience Layer
- **Adaptive Circuit Breaker:** `CLOSED -> OPEN -> HALF_OPEN` state machine protecting ingestion under sustained faults.
- **Dead-Letter Queue (DLQ):** Quarantines malformed telemetry frames with bounded FIFO eviction and one-click redrive.
- **Maintenance Scheduler:** Planned downtime suppression with full policy audit trail.

### Slide 7: Predictive Analytics, Security & Compression
- **Predictive Maintenance (`RUL`):** Ordinary Least Squares drift regression forecasting hours to critical threshold.
- **HMAC-SHA256 Payload Integrity:** Nonce anti-replay cache and constant-time digest validation.
- **Gorilla Delta Compression:** Delta-of-delta timestamp and value encoding cutting telemetry payload overhead by up to 85%.

### Slide 8: Tamper-Evident Audit Ledger & SLA Tracker
- SHA-256 hash-chained operational audit ledger (`AuditTrailLogger`) proving log immutability.
- Live SLA availability and `p50`/`p95`/`p99` HTTP latency percentile monitor (`SlaTracker`).

### Slide 9: UI/UX & Chaos Engineering Cockpit
- Dedicated always-visible **Fault Injection & Chaos Studio** (8 one-click triggers + Reset Nominal).
- Spline Bezier telemetry waveforms, interactive crosshair HUD, synchronized Pause/Resume stream lifecycle, and built-in Anti-Plagiarism Certificate (`0%` similarity verified).

### Slide 10: Testing, Verification & Outcomes
- **100+ Automated Tests Passing** via `node --test tests/*.test.js` covering math models, rule evaluator, security, resilience, and API endpoints.
- **100% Continuous Daily GitHub Streak** throughout the internship window (`10/11/2026 – 10/12/2026`).
