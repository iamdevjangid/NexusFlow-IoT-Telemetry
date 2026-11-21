# NexusFlow Telemetry & Mathematical Specification
**Project:** NexusFlow: Visual IoT Telemetry & Rule Engine  
**Internship Reference:** ITS/WEB/1793 | Infotact Solutions  
**Author:** Dev Jangid (`iamdevjangid`)  
**Standard:** ISO 9001:2015 Approved Quality Management  

---

## 1. Mathematical Models & Signal Processing

### 1.1 Welford's Algorithm for Online Statistical Accumulation
To avoid catastrophic numerical cancellation and minimize memory footprint $O(1)$, NexusFlow implements B. P. Welford's algorithm (1962) to calculate online running mean $\mu_k$ and sample variance $s^2_k$:

$$\mu_k = \mu_{k-1} + \frac{x_k - \mu_{k-1}}{k}$$

$$M_{2,k} = M_{2,k-1} + (x_k - \mu_{k-1})(x_k - \mu_k)$$

$$s^2 = \frac{M_{2,k}}{k - 1}$$

### 1.2 1D Discrete Kalman Filter
Raw sensor readings from high-vibration turbofans and noisy electrical inverters are conditioned using a recursive 1D Kalman filter:

1. **State Prediction:**
   $$\hat{x}_k^- = \hat{x}_{k-1}$$
   $$P_k^- = P_{k-1} + Q$$

2. **Measurement Update:**
   $$K_k = \frac{P_k^-}{P_k^- + R}$$
   $$\hat{x}_k = \hat{x}_k^- + K_k(z_k - \hat{x}_k^-)$$
   $$P_k = (1 - K_k)P_k^-$$

Where $Q = 0.005$ (process noise covariance) and $R = 0.08$ (measurement noise covariance).

### 1.3 Largest-Triangle-Three-Buckets (LTTB) Decimation
To render 10,000+ points on HTML5 Canvas at 60 FPS without visual degradation, NexusFlow applies Sveinn Steinarsson's LTTB downsampling algorithm. The algorithm splits points into $k$ chronological buckets and selects the point that maximizes the triangular area formed with the previous selected point and the average of the subsequent bucket:

$$\text{Area} = \frac{1}{2} \left| x_A(y_B - y_C) + x_B(y_C - y_A) + x_C(y_A - y_B) \right|$$

---

## 2. Telemetry Ingestion Contract
```json
{
  "deviceId": "turbofan_alpha",
  "profile": "industrial_aviation",
  "metric": "vibration_rms",
  "value": 4.25,
  "unit": "mm/s",
  "timestamp": 1795713500000,
  "source": "sensor_hw_kernel"
}
```
All readings are validated through JSON schema contracts before pipeline entry.
