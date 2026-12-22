class DiagnosticPlaybookEngine {
  constructor() {
    this.playbooks = new Map();
  }

  registerPlaybook(config) {
    if (!config || typeof config !== 'object') {
      throw new Error('Playbook configuration must be an object');
    }
    const {
      ruleId,
      title,
      priority = 'MEDIUM',
      estimatedMttrMinutes = 15,
      recommendedCommand = null,
      steps
    } = config;

    if (!ruleId || typeof ruleId !== 'string' || !ruleId.trim()) {
      throw new Error('ruleId must be a non-empty string');
    }
    if (!title || typeof title !== 'string' || !title.trim()) {
      throw new Error('title must be a non-empty string');
    }
    if (!Array.isArray(steps) || steps.length === 0 || steps.some((s) => typeof s !== 'string' || !s.trim())) {
      throw new Error('steps must be a non-empty array of non-empty strings');
    }

    const allowedPriorities = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
    const normalizedPriority = String(priority).toUpperCase();
    if (!allowedPriorities.includes(normalizedPriority)) {
      throw new Error(`priority must be one of ${allowedPriorities.join(', ')}`);
    }

    const playbook = {
      ruleId: ruleId.trim(),
      title: title.trim(),
      priority: normalizedPriority,
      estimatedMttrMinutes: Number.isFinite(Number(estimatedMttrMinutes)) ? Number(estimatedMttrMinutes) : 15,
      recommendedCommand: recommendedCommand ? String(recommendedCommand).trim() : null,
      steps: steps.map((s) => s.trim()),
      updatedAt: new Date().toISOString()
    };

    this.playbooks.set(playbook.ruleId, playbook);
    return playbook;
  }

  recommendForRule(ruleId, context = {}) {
    const key = typeof ruleId === 'string' ? ruleId.trim() : '';
    if (key && this.playbooks.has(key)) {
      return {
        matched: true,
        playbook: this.playbooks.get(key),
        context
      };
    }

    return {
      matched: false,
      playbook: {
        ruleId: key || 'unknown_rule',
        title: 'General Telemetry Anomaly Triage',
        priority: 'MEDIUM',
        estimatedMttrMinutes: 15,
        recommendedCommand: 'RUN_DIAGNOSTIC_SCAN',
        steps: [
          'Verify sensor heartbeat and inspect the latest telemetry payload',
          'Check AST rule threshold configuration and dead-letter queue entries',
          'Confirm asset status in Topology Mapper and Fleet Matrix'
        ],
        fallback: true
      },
      context
    };
  }

  listPlaybooks() {
    return Array.from(this.playbooks.values());
  }
}

module.exports = { DiagnosticPlaybookEngine };
