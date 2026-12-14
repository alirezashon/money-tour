import type { MonitorLog, MonitorView } from '../types.js';

export interface SloOptions { windowHours?: number; availabilityTarget?: number; latencyTarget?: number; latencyMs?: number; }
export function sloOptions(input: SloOptions = {}) {
  const options = { windowHours: input.windowHours ?? 24, availabilityTarget: input.availabilityTarget ?? 99.9, latencyTarget: input.latencyTarget ?? 99, latencyMs: input.latencyMs ?? 1000 };
  for (const [key, min, max] of [['windowHours', 1, 87600], ['availabilityTarget', 0.01, 99.9999], ['latencyTarget', 0.01, 99.9999], ['latencyMs', 1, 120000]] as const)
    if (!Number.isFinite(options[key]) || options[key] < min || options[key] > max) throw new Error('Invalid service objective.');
  return options;
}
export function summarizeTelemetry(logs: MonitorLog[], monitors: MonitorView[], input: SloOptions = {}, now = Date.now()) {
  const objectives = sloOptions(input);
  const from = now - objectives.windowHours * 3600000;
  const samples = logs.filter(row => row.event === 'check.completed.scheduled' && row.result && ['up', 'down'].includes(row.result.status) && Date.parse(row.at) >= from && Date.parse(row.at) <= now);
  const byMonitor = new Map<string, MonitorLog[]>();
  for (const row of samples) { const rows = byMonitor.get(row.monitorId) ?? []; rows.push(row); byMonitor.set(row.monitorId, rows); }
  function objective(total: number, bad: number, target: number) {
    const budget = total * (1 - target / 100);
    return { total, bad, achievedPercent: total ? 100 * (total - bad) / total : null, targetPercent: target,
      remainingBudgetPercent: total ? 100 * (budget - bad) / budget : null, burnRate: total ? bad / budget : null };
  }
  const items = monitors.map(monitor => {
    const rows = byMonitor.get(monitor.id) ?? [];
    const latencyRows = rows.filter(row => row.result?.status === 'down' || (typeof row.result?.latencyMs === 'number' && Number.isFinite(row.result.latencyMs)));
    const bad = (row: MonitorLog) => row.result?.status === 'down';
    const short = rows.filter(row => Date.parse(row.at) >= now - 300000);
    const hour = rows.filter(row => Date.parse(row.at) >= now - 3600000);
    return { id: monitor.id, name: monitor.name, enabled: monitor.enabled, protocol: monitor.probeType ?? 'http',
      availability: objective(rows.length, rows.filter(bad).length, objectives.availabilityTarget),
      latency: objective(latencyRows.length, latencyRows.filter(row => bad(row) || row.result!.latencyMs! > objectives.latencyMs).length, objectives.latencyTarget),
      burnRate5m: objective(short.length, short.filter(bad).length, objectives.availabilityTarget).burnRate,
      burnRate1h: objective(hour.length, hour.filter(bad).length, objectives.availabilityTarget).burnRate };
  });
  return { generatedAt: new Date(now).toISOString(), from: new Date(from).toISOString(), sampleBased: true, source: 'retained-scheduled-checks', objectives, monitors: items };
}
export function prometheusMetrics(report: ReturnType<typeof summarizeTelemetry>) {
  const lines = ['# HELP money_tour_monitors Configured monitors grouped by protocol.', '# TYPE money_tour_monitors gauge',
    '# HELP money_tour_window_checks Retained scheduled check observations in the rolling window.', '# TYPE money_tour_window_checks gauge',
    '# HELP money_tour_slo_target_ratio Configured sample based service objective.', '# TYPE money_tour_slo_target_ratio gauge',
    `money_tour_slo_target_ratio{objective="availability"} ${report.objectives.availabilityTarget / 100}`,
    `money_tour_slo_target_ratio{objective="latency"} ${report.objectives.latencyTarget / 100}`];
  const groups = new Map<string, { count: number; up: number; down: number }>();
  for (const monitor of report.monitors) {
    const group = groups.get(monitor.protocol) ?? { count: 0, up: 0, down: 0 };
    group.count++; group.down += monitor.availability.bad; group.up += monitor.availability.total - monitor.availability.bad;
    groups.set(monitor.protocol, group);
  }
  for (const [protocol, group] of groups) {
    lines.push(`money_tour_monitors{protocol="${protocol}"} ${group.count}`);
    for (const status of ['up', 'down'] as const) lines.push(`money_tour_window_checks{protocol="${protocol}",status="${status}"} ${group[status]}`);
  }
  return lines.join('\n') + '\n';
}
