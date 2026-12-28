const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { RuleDependencyGraph } = require('../backend/engine/ruleDependencyGraph');

describe('RuleDependencyGraph', () => {
  it('analyzes AST rules to index metrics and detect threshold conflicts and shadowing', () => {
    const graph = new RuleDependencyGraph();
    const rules = [
      {
        id: 'rule_cpu_crit',
        severity: 'CRITICAL',
        condition: { metric: 'host_cpu_utilization', operator: '>', threshold: 80 }
      },
      {
        id: 'rule_cpu_warn_shadowed',
        severity: 'WARNING',
        condition: { metric: 'host_cpu_utilization', operator: '>', threshold: 85 }
      },
      {
        id: 'rule_composite_vib',
        severity: 'HIGH',
        condition: {
          operator: 'AND',
          conditions: [{ metric: 'vibration_rms', operator: '>', threshold: 12 }]
        }
      }
    ];

    const analysis = graph.analyzeRules(rules);
    assert.equal(analysis.rulesAnalyzed, 3);
    assert.equal(analysis.metricsIndex.host_cpu_utilization.length, 2);
    assert.equal(analysis.conflicts.length, 1);
    assert.equal(analysis.conflicts[0].type, 'WARNING_SHADOWED_BY_CRITICAL');
  });

  it('suppresses downstream child alerts when causal parent rule fires', () => {
    const graph = new RuleDependencyGraph();
    graph.addDependency('rule_turbofan_egt_overheat', 'rule_turbofan_vibration');
    graph.addDependency('rule_turbofan_vibration', 'rule_bearing_oil_pressure');

    const result = graph.filterSuppressedRules([
      'rule_turbofan_egt_overheat',
      'rule_turbofan_vibration',
      'rule_bearing_oil_pressure',
      'rule_solar_frequency_deviation'
    ]);

    assert.deepEqual(result.activeRuleIds, [
      'rule_turbofan_egt_overheat',
      'rule_solar_frequency_deviation'
    ]);
    assert.equal(result.suppressed.length, 2);
  });

  it('rejects self-dependencies and dependency cycles', () => {
    const graph = new RuleDependencyGraph();
    graph.addDependency('rule_a', 'rule_b');
    graph.addDependency('rule_b', 'rule_c');

    assert.throws(() => graph.addDependency('rule_a', 'rule_a'), /depend on itself/);
    assert.throws(() => graph.addDependency('rule_c', 'rule_a'), /dependency cycle/);
  });
});
