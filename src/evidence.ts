import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadRegistry, loadTable, runnerGate, type RegistryGate } from './check.ts';
import { selectEngineTable } from './engine-table.ts';
import { rungsVersion } from './substitute.ts';

/**
 * What the gate runner records about its own runs, and how that record is read
 * back. Specified in docs/design/evidence-layer.md (EVO-###); what may be stored
 * at all is ADR-0005 and ADR-0012.
 */

export const LEDGER_PATH = '.ai/.gate-ledger.jsonl';
export const RUN_ROW_VERSION = 1;

/**
 * Older readers sum `ms` per `tier` and count a row without a tier as damaged.
 * This value is no repository's tier, so 0.5.0 passes over the row in silence
 * and its budget report is unchanged (EVO-103).
 */
const RUN_ROW_TIER = '(run)';

/**
 * The whole run row (EVO-101). An allow-list: a test compares the exact keys, so
 * a new field is a decision and not a side effect. No name, host, path, branch,
 * prompt or output belongs here (EVO-102).
 */
export interface RunRow {
  kind: 'run';
  v: number;
  run: string;
  tier: string;
  ms: number;
  rungs: string | null;
  requested: string;
  gates: number;
  head: string | null;
  dirty: boolean | null;
  untracked: boolean | null;
  os: string;
  node: number;
  surface: 'cli' | 'ui';
  ci: boolean;
}

export interface RunContext {
  run: string;
  ms: number;
  requested?: string;
  gates: number;
  surface: 'cli' | 'ui';
}

function gitText(root: string, args: string[]): string | null {
  try {
    return execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
      maxBuffer: 16 * 1024 * 1024,
      // Reading state must not take the index lock from a concurrent commit.
      env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
      windowsHide: true,
    });
  } catch {
    return null;
  }
}

/**
 * What git can say about the tree. Read before the gates run, because that is
 * the tree they examined. Anything it cannot say is `null`, never a guess (EVO-105).
 */
export function treeState(root: string): Pick<RunRow, 'head' | 'dirty' | 'untracked'> {
  const status = gitText(root, ['status', '--porcelain=v2', '--branch', '--untracked-files=normal']);
  if (status === null) return { head: null, dirty: null, untracked: null };
  const lines = status.split('\n').filter(Boolean);
  const oid = lines.find((l) => l.startsWith('# branch.oid '))?.slice('# branch.oid '.length);
  return {
    head: oid && /^[0-9a-f]{40,64}$/.test(oid) ? oid : null,
    dirty: lines.some((l) => /^[12u] /.test(l)),
    untracked: lines.some((l) => l.startsWith('? ')),
  };
}

export function runRow(context: RunContext, tree: ReturnType<typeof treeState>): RunRow {
  let version: string | null = null;
  try {
    version = rungsVersion();
  } catch {
    /* an unreadable package manifest is an unknown version, not a failed check */
  }
  const ci = process.env.CI;
  return {
    kind: 'run',
    v: RUN_ROW_VERSION,
    run: context.run,
    tier: RUN_ROW_TIER,
    ms: context.ms,
    rungs: version,
    requested: context.requested ?? 'all',
    gates: context.gates,
    ...tree,
    os: process.platform,
    node: Number(process.versions.node.split('.')[0]),
    surface: context.surface,
    ci: !!ci && ci !== 'false' && ci !== '0',
  };
}

// ── reading ───────────────────────────────────────────────────────────────────

export interface GateEvidence {
  id: string;
  registered: boolean;
  runs: number;
  fired: number;
  couldNotRun: number;
  lastFired: string | null;
  /** Withheld (`null`) below `MIN_PERCENTILE_RUNS`. */
  medianMs: number | null;
  p90Ms: number | null;
  maxMs: number;
  totalMs: number;
  /** Share of all recorded gate time, 0 to 1. */
  share: number;
}

export interface Evidence {
  state: 'report' | 'absent' | 'disabled';
  gates: GateEvidence[];
  registeredWithoutRuns: string[];
  identical: string[][];
  rows: number;
  unreadable: number;
  first: string | null;
  last: string | null;
  /** Distinct run ids; rows older than run ids cannot be grouped. */
  identifiableRuns: number;
  rowsWithoutRunId: number;
  runsWithContext: number;
  modifiedTreeRuns: number;
  ciRuns: number;
  revisions: number;
}

/** Below this a percentile describes individual runs, not a distribution (EVO-202). */
export const MIN_PERCENTILE_RUNS = 10;
export const MIN_RUNS = 3;

function percentile(sorted: number[], p: number): number {
  return sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)];
}

const isText = (v: unknown): v is string => typeof v === 'string';

export function collectEvidence(root: string): Evidence {
  const { runner, gates } = loadRegistry(root);
  const registered = gates.filter(runnerGate);
  const evidence: Evidence = {
    state: 'report',
    gates: [],
    registeredWithoutRuns: [],
    identical: identicalChecks(root, registered),
    rows: 0,
    unreadable: 0,
    first: null,
    last: null,
    identifiableRuns: 0,
    rowsWithoutRunId: 0,
    runsWithContext: 0,
    modifiedTreeRuns: 0,
    ciRuns: 0,
    revisions: 0,
  };
  const path = join(root, LEDGER_PATH);
  if (!existsSync(path)) return { ...evidence, state: runner.ledger === false ? 'disabled' : 'absent' };

  const by = new Map<string, { ms: number[]; fired: number; couldNotRun: number; lastFired: string | null }>();
  const runIds = new Set<string>();
  const context = new Map<string, any>();
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    let row: any;
    try {
      row = JSON.parse(line);
    } catch {
      evidence.unreadable++;
      continue;
    }
    if (row?.kind === 'run') {
      if (row.v === RUN_ROW_VERSION && isText(row.run)) context.set(row.run, row);
      else evidence.unreadable++;
      continue;
    }
    if (!isText(row?.id) || !isText(row?.status) || !Number.isFinite(row?.ms) || row.ms < 0) {
      evidence.unreadable++;
      continue;
    }
    evidence.rows++;
    if (isText(row.run)) runIds.add(row.run);
    else evidence.rowsWithoutRunId++;
    const when: string | null = isText(row.run) ? row.run : isText(row.at) ? row.at : null;
    if (when && (!evidence.first || when < evidence.first)) evidence.first = when;
    if (when && (!evidence.last || when > evidence.last)) evidence.last = when;
    const g = by.get(row.id) ?? { ms: [], fired: 0, couldNotRun: 0, lastFired: null };
    g.ms.push(row.ms);
    if (row.status === 'fail') {
      g.fired++;
      if (when && (!g.lastFired || when > g.lastFired)) g.lastFired = when;
    } else if (row.status !== 'pass') g.couldNotRun++;
    by.set(row.id, g);
  }

  const known = new Set(registered.map((g) => g.id));
  const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
  const total = sum([...by.values()].map((g) => sum(g.ms)));
  evidence.gates = [...by]
    .map(([id, g]) => {
      const sorted = [...g.ms].sort((a, b) => a - b);
      const enough = sorted.length >= MIN_PERCENTILE_RUNS;
      const totalMs = sum(sorted);
      return {
        id,
        registered: known.has(id),
        runs: sorted.length,
        fired: g.fired,
        couldNotRun: g.couldNotRun,
        lastFired: g.lastFired,
        medianMs: enough ? percentile(sorted, 0.5) : null,
        p90Ms: enough ? percentile(sorted, 0.9) : null,
        maxMs: sorted[sorted.length - 1],
        totalMs,
        share: total ? totalMs / total : 0,
      };
    })
    .sort((a, b) => b.totalMs - a.totalMs || (a.id < b.id ? -1 : 1));
  evidence.registeredWithoutRuns = registered.map((g) => g.id).filter((id) => !by.has(id));
  evidence.identifiableRuns = runIds.size;
  const contexts = [...context].filter(([run]) => runIds.has(run)).map(([, row]) => row);
  evidence.runsWithContext = contexts.length;
  evidence.modifiedTreeRuns = contexts.filter((r) => r.dirty === true || r.untracked === true).length;
  evidence.ciRuns = contexts.filter((r) => r.ci === true).length;
  evidence.revisions = new Set(contexts.map((r) => r.head).filter(isText)).size;
  return evidence;
}

/**
 * Registered gates that perform the same check: the same engine on the same
 * resolved table section, or the same shell command (EVO-204). Derived from the
 * registry, so it needs no ledger. A gate whose table does not load is left out:
 * the runner already reports it as an error.
 */
export function identicalChecks(root: string, gates: RegistryGate[]): string[][] {
  const groups = new Map<string, string[]>();
  for (const g of gates) {
    let key: string;
    if (g.kind === 'command' && g.command) key = `command\0${g.command.trim()}`;
    else if (g.engine && g.table) {
      try {
        const table = loadTable(g.table, root);
        if (!table) continue;
        key = `${g.engine}\0${JSON.stringify(selectEngineTable(table, g.engine, g.id))}`;
      } catch {
        continue;
      }
    } else continue;
    groups.set(key, [...(groups.get(key) ?? []), g.id]);
  }
  return [...groups.values()].filter((ids) => ids.length > 1);
}
