/**
 * NexusFlow Signed Outbound Webhook & Alert Escalation Dispatcher
 *
 * Delivers real-time incident alerts to external webhook subscribers with
 * HMAC-SHA256 payload signatures (X-NexusFlow-Signature), severity filtering,
 * and bounded delivery audit logs.
 */

const crypto = require('crypto');

class WebhookDispatcher {
  constructor(options = {}) {
    this.transport = options.transport || null;
    this.subscriptions = new Map(); // Map<id, { id, url, secret, minSeverity, active }>
    this.deliveryHistory = [];
    this.maxHistory = options.maxHistory || 200;
  }

  _severityRank(severity) {
    const s = (severity || 'INFO').toUpperCase();
    if (s === 'CRITICAL') return 3;
    if (s === 'WARNING') return 2;
    return 1;
  }

  registerWebhook({ id, url, secret = 'nexusflow_webhook_secret', minSeverity = 'WARNING' }) {
    if (!id || !url || !/^https?:\/\//i.test(url)) {
      throw new Error('Valid webhook id and http(s) url are required');
    }
    const sub = {
      id,
      url,
      secret,
      minSeverity: minSeverity.toUpperCase(),
      active: true,
      createdAt: Date.now()
    };
    this.subscriptions.set(id, sub);
    return { id: sub.id, url: sub.url, minSeverity: sub.minSeverity, active: sub.active };
  }

  unregisterWebhook(id) {
    return this.subscriptions.delete(id);
  }

  signPayload(bodyJson, secret) {
    return crypto.createHmac('sha256', secret).update(bodyJson).digest('hex');
  }

  async dispatchAlert(alert) {
    const alertRank = this._severityRank(alert.severity);
    const bodyObj = {
      event: 'nexusflow.alert.triggered',
      timestamp: alert.timestamp || Date.now(),
      alert
    };
    const bodyJson = JSON.stringify(bodyObj);
    const results = [];

    for (const sub of this.subscriptions.values()) {
      if (!sub.active || alertRank < this._severityRank(sub.minSeverity)) {
        continue;
      }

      const signature = this.signPayload(bodyJson, sub.secret);
      const headers = {
        'Content-Type': 'application/json',
        'X-NexusFlow-Signature': `sha256=${signature}`,
        'X-NexusFlow-Webhook-Id': sub.id
      };

      let status = 'DELIVERED';
      let httpStatus = 200;
      let error = null;

      try {
        if (this.transport) {
          const resp = await this.transport(sub.url, { method: 'POST', headers, body: bodyJson });
          httpStatus = resp.status || 200;
          if (!resp.ok && httpStatus >= 400) {
            status = 'FAILED';
          }
        } else {
          // Local non-blocking dispatch fallback when no external transport is configured
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 1500);
          try {
            const resp = await fetch(sub.url, { method: 'POST', headers, body: bodyJson, signal: controller.signal });
            httpStatus = resp.status;
            if (!resp.ok) status = 'FAILED';
          } finally {
            clearTimeout(timer);
          }
        }
      } catch (err) {
        status = 'FAILED';
        httpStatus = 0;
        error = err.message;
      }

      const record = {
        webhookId: sub.id,
        url: sub.url,
        ruleId: alert.ruleId,
        severity: alert.severity,
        status,
        httpStatus,
        error,
        signature,
        timestamp: Date.now()
      };
      this.deliveryHistory.push(record);
      if (this.deliveryHistory.length > this.maxHistory) {
        this.deliveryHistory.shift();
      }
      results.push(record);
    }

    return results;
  }

  listWebhooks() {
    return Array.from(this.subscriptions.values()).map(({ id, url, minSeverity, active, createdAt }) => ({
      id,
      url,
      minSeverity,
      active,
      createdAt
    }));
  }

  getDeliveryHistory(limit = 50) {
    return this.deliveryHistory.slice(-limit).reverse();
  }
}

module.exports = { WebhookDispatcher };
