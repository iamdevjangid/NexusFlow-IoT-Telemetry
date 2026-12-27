const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { EnergyEfficiencyProfiler } = require('../backend/engine/energyEfficiencyProfiler');

describe('EnergyEfficiencyProfiler', () => {
  it('computes nominal energy conversion efficiency and fleet averages', () => {
    const profiler = new EnergyEfficiencyProfiler();
    profiler.registerProfile({
      deviceId: 'solar_inv_1',
      baselineEfficiencyPct: 94,
      maxDegradationPct: 6
    });

    const s1 = profiler.recordSample({ deviceId: 'solar_inv_1', inputPower: 100, outputWork: 95 });
    const s2 = profiler.recordSample({ deviceId: 'solar_inv_1', inputPower: 100, outputWork: 91 });

    assert.equal(s1.efficiencyPct, 95);
    assert.equal(s1.degraded, false);
    assert.equal(s2.efficiencyPct, 91);

    const summary = profiler.getDeviceSummary('solar_inv_1');
    assert.equal(summary.avgEfficiencyPct, 93);
    assert.equal(summary.status, 'OPTIMAL');

    const fleet = profiler.getFleetEfficiencyReport();
    assert.equal(fleet.devicesCount, 1);
    assert.equal(fleet.fleetAvgEfficiencyPct, 93);
  });

  it('flags DEGRADED status when efficiency falls below acceptable threshold', () => {
    const profiler = new EnergyEfficiencyProfiler();
    profiler.registerProfile({
      deviceId: 'turbofan_1',
      baselineEfficiencyPct: 85,
      maxDegradationPct: 10
    });

    const degradedSample = profiler.recordSample({
      deviceId: 'turbofan_1',
      inputPower: 200,
      outputWork: 130
    });

    assert.equal(degradedSample.efficiencyPct, 65);
    assert.equal(degradedSample.wastePct, 35);
    assert.equal(degradedSample.degraded, true);
    assert.equal(profiler.getFleetEfficiencyReport().degradedDevicesCount, 1);
  });

  it('validates profile bounds and invalid sample measurements', () => {
    const profiler = new EnergyEfficiencyProfiler();

    assert.throws(
      () => profiler.registerProfile({ deviceId: 'd1', baselineEfficiencyPct: 120 }),
      /between 0 and 100/
    );
    assert.throws(
      () => profiler.recordSample({ deviceId: 'd1', inputPower: 0, outputWork: 10 }),
      /positive finite number/
    );
    assert.throws(
      () => profiler.recordSample({ deviceId: 'd1', inputPower: 50, outputWork: -2 }),
      /non-negative finite number/
    );
  });
});
