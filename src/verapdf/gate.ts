import type { VeraResult } from './report.js';

export type KnownFailure = { rule: string; reason: string };
export type GateResult = { newFailures: string[]; resolved: string[]; ok: boolean };

export function gate(result: VeraResult, known: KnownFailure[]): GateResult {
  const failed = new Set(result.failedRules.map((r) => r.id));
  const knownIds = new Set(known.map((k) => k.rule));
  const newFailures = [...failed].filter((id) => !knownIds.has(id));
  const resolved = [...knownIds].filter((id) => !failed.has(id));
  return { newFailures, resolved, ok: newFailures.length === 0 };
}
