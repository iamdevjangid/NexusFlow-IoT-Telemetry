class RuleDependencyGraph {
  constructor() {
    // Map<parentRuleId, Set<childRuleId>>
    this.edges = new Map();
  }

  _extractLeafPredicates(node, out = []) {
    if (!node || typeof node !== 'object') return out;

    if (typeof node.metric === 'string' && node.operator !== undefined) {
      out.push({
        metric: node.metric,
        operator: node.operator,
        threshold: Number(node.threshold)
      });
    }

    if (Array.isArray(node.conditions)) {
      for (const child of node.conditions) {
        this._extractLeafPredicates(child, out);
      }
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        this._extractLeafPredicates(child, out);
      }
    }
    if (node.left) this._extractLeafPredicates(node.left, out);
    if (node.right) this._extractLeafPredicates(node.right, out);

    return out;
  }

  _hasPath(startId, targetId, visited = new Set()) {
    if (startId === targetId) return true;
    if (visited.has(startId)) return false;
    visited.add(startId);

    const children = this.edges.get(startId);
    if (!children) return false;
    for (const nextId of children) {
      if (this._hasPath(nextId, targetId, visited)) {
        return true;
      }
    }
    return false;
  }

  addDependency(parentRuleId, childRuleId) {
    if (!parentRuleId || typeof parentRuleId !== 'string' || !childRuleId || typeof childRuleId !== 'string') {
      throw new Error('parentRuleId and childRuleId must be non-empty strings');
    }
    const parent = parentRuleId.trim();
    const child = childRuleId.trim();
    if (parent === child) {
      throw new Error('A rule cannot depend on itself');
    }
    if (this._hasPath(child, parent)) {
      throw new Error(`Adding ${parent} -> ${child} would create a dependency cycle`);
    }

    if (!this.edges.has(parent)) {
      this.edges.set(parent, new Set());
    }
    this.edges.get(parent).add(child);
    return { parentRuleId: parent, childRuleId: child };
  }

  analyzeRules(rules = []) {
    const metricMap = new Map();
    const conflicts = [];

    for (const rule of rules) {
      const predicates = this._extractLeafPredicates(rule.condition);
      for (const pred of predicates) {
        if (!metricMap.has(pred.metric)) {
          metricMap.set(pred.metric, []);
        }
        metricMap.get(pred.metric).push({
          ruleId: rule.id,
          severity: rule.severity || 'WARNING',
          operator: pred.operator,
          threshold: pred.threshold
        });
      }
    }

    for (const [metric, entries] of metricMap.entries()) {
      for (let i = 0; i < entries.length; i += 1) {
        for (let j = i + 1; j < entries.length; j += 1) {
          const a = entries[i];
          const b = entries[j];
          if (a.operator === b.operator && Number.isFinite(a.threshold) && Number.isFinite(b.threshold)) {
            if (a.threshold === b.threshold) {
              conflicts.push({
                type: 'DUPLICATE_THRESHOLD',
                metric,
                rules: [a.ruleId, b.ruleId],
                operator: a.operator,
                threshold: a.threshold
              });
            } else if (
              (a.operator === '>' || a.operator === '>=') &&
              ((a.severity === 'CRITICAL' && b.severity === 'WARNING' && a.threshold <= b.threshold) ||
                (b.severity === 'CRITICAL' && a.severity === 'WARNING' && b.threshold <= a.threshold))
            ) {
              conflicts.push({
                type: 'WARNING_SHADOWED_BY_CRITICAL',
                metric,
                rules: [a.ruleId, b.ruleId]
              });
            }
          }
        }
      }
    }

    const dependencies = [];
    for (const [parentRuleId, children] of this.edges.entries()) {
      dependencies.push({ parentRuleId, children: Array.from(children) });
    }

    return {
      rulesAnalyzed: rules.length,
      metricsIndex: Object.fromEntries(metricMap.entries()),
      conflicts,
      dependencies
    };
  }

  filterSuppressedRules(firingRuleIds = []) {
    const firingSet = new Set(firingRuleIds);
    const suppressed = [];
    const activeRuleIds = [];

    for (const ruleId of firingRuleIds) {
      let suppressedBy = null;
      for (const candidateParent of firingSet) {
        if (candidateParent !== ruleId && this._hasPath(candidateParent, ruleId)) {
          suppressedBy = candidateParent;
          break;
        }
      }
      if (suppressedBy) {
        suppressed.push({ ruleId, suppressedBy });
      } else {
        activeRuleIds.push(ruleId);
      }
    }

    return { activeRuleIds, suppressed };
  }
}

module.exports = { RuleDependencyGraph };
