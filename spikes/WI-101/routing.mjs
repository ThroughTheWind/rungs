// WI-101 Pilot B — validation routing from one declaration.
//
// A disposable design harness, not shipped behaviour. One declaration maps path patterns to
// registered gate ids; from it the harness produces both the instruction-matrix rows and a
// read-only explanation for a set of changed paths. It reuses the real registry loader, the real
// cumulative-tier rule (ADR-0008) and the real glob matcher, and it never executes a check, never
// invents a per-gate command and never claims a matched set is sufficient validation.

import { execFileSync } from 'node:child_process';
import { parse } from 'smol-toml';
import { loadRegistry, runnerGate, tierSelects } from '../../src/check.ts';
import { globToRegExp } from '../../src/glob.ts';

/** `[[route]] paths = [...] gates = [...]`. Shape only; targets are resolved against the registry later. */
export function parseRoutes(text) {
  const raw = parse(text);
  const routes = raw.route;
  if (!Array.isArray(routes)) throw new Error('A routing declaration is an array of [[route]] tables.');
  return routes.map((route, index) => {
    const strings = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' && x.trim());
    if (!strings(route.paths) || !strings(route.gates))
      throw new Error(`[[route]] ${index + 1} needs non-empty string arrays 'paths' and 'gates'.`);
    return { index, paths: route.paths, gates: route.gates, note: typeof route.note === 'string' ? route.note : null };
  });
}

/** Repository-relative, slash-separated, no leading `./`. Case is preserved: the registry's globs are literal. */
export function normalizePath(path) {
  return String(path).replaceAll('\\', '/').replace(/^(\.\/)+/, '').replace(/\/{2,}/g, '/');
}

/** What each declared gate id is, from the registry alone. */
export function classifyTargets(ids, registry) {
  const targets = {};
  for (const id of new Set(ids)) {
    const gate = registry.gates.find((g) => g.id === id);
    if (!gate) targets[id] = { state: 'missing', reason: 'no gate with this id in .ai/gates.toml (retired, mistyped or never registered)' };
    else if (gate.trigger) targets[id] = { state: 'hook', tier: gate.tier ?? null, reason: `lifecycle hook (${gate.trigger}); the harness runs it, check does not` };
    else if (gate.surface === 'explain') targets[id] = { state: 'explain', tier: gate.tier ?? null, reason: 'explain-only detector; doctor --explain reports it, check never runs it' };
    else if (gate.tier && !(registry.runner.tiers ?? []).includes(gate.tier))
      targets[id] = { state: 'runner', tier: gate.tier, undeclaredTier: true, reason: `runner gate on tier '${gate.tier}', which [runner] tiers does not declare` };
    else targets[id] = { state: 'runner', tier: gate.tier ?? null, command: gate.command ?? null, engine: gate.engine ?? null, reason: gate.command ? 'runner gate with a registered command' : 'runner gate with a declared engine and no command field' };
  }
  return targets;
}

/** The smallest cumulative tier that selects every matched runner gate, or the default operation. */
export function handoffFor(matchedRunnerIds, registry) {
  const tiers = registry.runner.tiers ?? [];
  const runner = registry.gates.filter(runnerGate);
  const matched = runner.filter((g) => matchedRunnerIds.includes(g.id));
  let chosen = null;
  // Vacuous truth is the trap here: with nothing matched, every tier "covers" the empty set, and
  // the harness would hand off `check fast` for a change that matched no gate at all.
  if (matched.length) for (const tier of tiers) if (matched.every((g) => tierSelects(tiers, tier, g.tier))) { chosen = tier; break; }
  const selected = chosen ? runner.filter((g) => tierSelects(tiers, chosen, g.tier)) : runner;
  return {
    tier: chosen,
    command: chosen ? `check ${chosen}` : 'check',
    matchedGates: matched.map((g) => g.id),
    additionalGates: selected.filter((g) => !matchedRunnerIds.includes(g.id)).map((g) => g.id),
    note: chosen
      ? `Tiers are cumulative levels (ADR-0008): '${chosen}' also runs every gate at or below it and every untiered gate.`
      : matched.length
        ? 'No declared tier covers every matched gate; the default operation runs every runner gate.'
        : 'No runner gate matched; the default operation is the only truthful handoff.',
  };
}

/**
 * Route changed paths to declared gates. `changes` are `{ path, kind, from? }` with kind one of
 * modified | added | deleted | renamed | untracked | copied | unmerged | unknown.
 */
export function routeChanges(routes, registry, changes) {
  const compiled = routes.map((route) => ({ ...route, matchers: route.paths.map((p) => globToRegExp(p)) }));
  const matched = [];
  const uncovered = [];
  for (const change of changes) {
    const path = normalizePath(change.path);
    const from = change.from ? normalizePath(change.from) : null;
    const hits = compiled.filter((route) => route.matchers.some((m) => m.test(path)));
    // A rename is routed on both names: the old surface lost a file and the new one gained one.
    const fromHits = from ? compiled.filter((route) => route.matchers.some((m) => m.test(from))) : [];
    const all = [...new Set([...hits, ...fromHits])];
    const entry = {
      path,
      kind: change.kind ?? 'unknown',
      from,
      routes: all.map((r) => r.index),
      gates: [...new Set(all.flatMap((r) => r.gates))],
      overlapping: all.length > 1,
      note:
        change.kind === 'deleted'
          ? 'Deleted: the gates that guard this surface still apply to what referenced it.'
          : change.kind === 'untracked'
            ? 'Untracked: routed like any change; Git has no history for it.'
            : change.kind === 'renamed'
              ? 'Renamed: routed on the old and the new path.'
              : null,
    };
    (all.length ? matched : uncovered).push(entry);
  }
  const targets = classifyTargets(routes.flatMap((r) => r.gates), registry);
  const matchedIds = [...new Set(matched.flatMap((m) => m.gates))];
  const runnerIds = matchedIds.filter((id) => targets[id]?.state === 'runner');
  const routed = new Set(routes.flatMap((r) => r.gates));
  return {
    matched,
    uncovered,
    targets,
    notRunnable: matchedIds.filter((id) => targets[id]?.state !== 'runner').map((id) => ({ id, ...targets[id] })),
    // The declaration's own maintenance gap: a runner gate nobody routed to is a surface the matrix
    // cannot name, and the only way to see it is to compare against the registry every time.
    unroutedGates: registry.gates.filter((g) => runnerGate(g) && !routed.has(g.id)).map((g) => g.id),
    handoff: handoffFor(runnerIds, registry),
    meaning:
      'A matched gate is one the declaration names for this surface. Passing it is not sufficient validation, an uncovered path is a gap in the declaration, and nothing here ran.',
  };
}

/** The instruction-matrix rows the shipped AGENTS.md template leaves to be filled by hand. */
export function renderMatrix(routes, registry, launcher = 'node .ai/rungs.mjs') {
  const rows = routes.map((route) => {
    const targets = classifyTargets(route.gates, registry);
    const runner = route.gates.filter((id) => targets[id].state === 'runner');
    const other = route.gates.filter((id) => targets[id].state !== 'runner');
    const handoff = handoffFor(runner, registry);
    const run = `\`${launcher} ${handoff.command}\` — ${runner.length ? `for ${runner.map((id) => `\`${id}\``).join(', ')}` : 'no runner gate declared'}${other.length ? `; not run by check: ${other.map((id) => `\`${id}\` (${targets[id].state})`).join(', ')}` : ''}`;
    return `| ${route.paths.map((p) => `\`${p}\``).join(', ')} | ${run} |`;
  });
  return ['| Change surface | Run |', '| --- | --- |', ...rows, `| anything | \`${launcher} check\` |`].join('\n');
}

/** Read-only Git comparison: tracked changes against a base plus untracked files. Never writes. */
export function readGitChanges(root, base) {
  const git = (args) =>
    execFileSync('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-C', root, ...args], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const changes = [];
  const kinds = { M: 'modified', A: 'added', D: 'deleted', R: 'renamed', C: 'copied', U: 'unmerged', T: 'modified' };
  const parts = git(['diff', '--name-status', '-M', '-z', base]).split('\0');
  for (let i = 0; i < parts.length; ) {
    const status = parts[i++];
    if (!status) continue;
    const kind = kinds[status[0]] ?? 'unknown';
    if (status[0] === 'R' || status[0] === 'C') changes.push({ kind, from: parts[i++], path: parts[i++] });
    else changes.push({ kind, path: parts[i++] });
  }
  for (const line of git(['status', '--porcelain=v1', '--untracked-files=all', '-z']).split('\0'))
    if (line.startsWith('?? ')) changes.push({ kind: 'untracked', path: line.slice(3) });
  return changes.filter((c) => c.path);
}

export function loadRepositoryRegistry(root) {
  return loadRegistry(root);
}
