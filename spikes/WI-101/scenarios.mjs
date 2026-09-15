// WI-101 scenario runner. Read-only over a repository; prints an explanation and exits.
//
//   node spikes/WI-101/scenarios.mjs relationships [root]
//   node spikes/WI-101/scenarios.mjs session [root] [session-file-or-"-" for stdin]
//   node spikes/WI-101/scenarios.mjs route <routes.toml> [root] (--git <base> | path...)
//   node spikes/WI-101/scenarios.mjs matrix <routes.toml> [root]
//
// Nothing here executes a gate, edits a record or is installed anywhere.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { inspectSnapshot } from '../../src/ui/inspect.ts';
import { explainRelationships, explainSessionReferences } from './relationships.mjs';
import { loadRepositoryRegistry, parseRoutes, readGitChanges, renderMatrix, routeChanges } from './routing.mjs';

const [mode, ...rest] = process.argv.slice(2);
const isRoot = (arg) => arg && !arg.startsWith('--') && !arg.endsWith('.toml');
const out = (value) => console.log(JSON.stringify(value, null, 2));

if (mode === 'relationships') {
  const root = resolve(isRoot(rest[0]) ? rest[0] : process.cwd());
  const snapshot = inspectSnapshot(root);
  const result = explainRelationships(snapshot.work.items);
  out({
    root,
    generation: snapshot.generation.slice(0, 12),
    records: result.records.filter((r) => r.declared),
    undeclared: result.undeclared,
    cycles: result.cycles,
    counts: result.counts,
    unsupportedStatuses: result.unsupportedStatuses,
    meaning: result.meaning,
  });
} else if (mode === 'session') {
  const root = resolve(isRoot(rest[0]) ? rest[0] : process.cwd());
  const snapshot = inspectSnapshot(root);
  const file = rest[1] === '-' ? readFileSync(0, 'utf8') : readFileSync(resolve(root, rest[1] ?? snapshot.work.session ?? '.ai/session.md'), 'utf8');
  out({ root, generation: snapshot.generation.slice(0, 12), ...explainSessionReferences(file, snapshot.work.items) });
} else if (mode === 'route' || mode === 'matrix') {
  const routesPath = rest[0];
  if (!routesPath) throw new Error('Name the routing declaration.');
  const root = resolve(isRoot(rest[1]) ? rest[1] : process.cwd());
  const routes = parseRoutes(readFileSync(resolve(routesPath), 'utf8'));
  const registry = loadRepositoryRegistry(root);
  if (mode === 'matrix') {
    console.log(renderMatrix(routes, registry));
  } else {
    const args = rest.slice(isRoot(rest[1]) ? 2 : 1);
    const gitAt = args.indexOf('--git');
    const changes = gitAt >= 0 ? readGitChanges(root, args[gitAt + 1] ?? 'HEAD') : args.map((path) => ({ path, kind: 'unknown' }));
    out({ root, source: gitAt >= 0 ? `git diff ${args[gitAt + 1] ?? 'HEAD'} + untracked (read-only)` : 'supplied paths', changes: changes.length, ...routeChanges(routes, registry, changes) });
  }
} else {
  console.error('Modes: relationships | session | route | matrix');
  process.exit(1);
}
