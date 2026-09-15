// WI-101 spike: positive and negative fixtures for the two prototype contracts. These gate the
// prototypes' structural claims; they install no consumer enforcement and ship nothing.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from './assert.js';
import { fixture, item } from './ui-helpers.js';
import { inspectSnapshot } from '../src/ui/inspect.ts';
import {
  classify,
  DEFAULT_COMPLETION,
  explainRelationships,
  explainSessionReferences,
} from '../spikes/WI-101/relationships.mjs';
import {
  classifyTargets,
  handoffFor,
  loadRepositoryRegistry,
  normalizePath,
  parseRoutes,
  readGitChanges,
  renderMatrix,
  routeChanges,
} from '../spikes/WI-101/routing.mjs';

const rec = (id, status, extra = {}) => ({ id, path: `docs/backlog/items/${id}.md`, status, fields: {}, ...extra });

test('Pilot A resolves declared prerequisites by status class and never guesses a custom status', () => {
  const records = [
    rec('WI-1', 'done'),
    rec('WI-2', 'rejected'),
    rec('WI-3', 'in_progress'),
    rec('WI-4', 'accepted'),
    rec('WI-5', 'waiting_for_owner'),
    rec('WI-6', 'proposed', { fields: { depends_on: ['WI-1', 'WI-2', 'WI-3', 'WI-4', 'WI-5', 'WI-9', 'WI-6', 'WI-1'] } }),
    rec('WI-7', 'proposed'),
    rec('WI-8', 'done', { fields: { depends_on: 'WI-1' } }),
  ];
  const out = explainRelationships(records);
  const six = out.records.find((r) => r.id === 'WI-6');
  assert.deepEqual(
    six.edges.map((e) => [e.target, e.state]),
    [
      ['WI-1', 'satisfied'],
      ['WI-2', 'terminal'],
      ['WI-3', 'unsatisfied'],
      ['WI-4', 'unsatisfied'],
      ['WI-5', 'unsupported'],
      ['WI-9', 'unresolved'],
      ['WI-6', 'invalid'],
      ['WI-1', 'invalid'],
    ],
  );
  assert.equal(six.edges[6].reason, 'self edge');
  assert.equal(six.edges[7].reason, 'duplicate edge');
  assert.equal(out.records.find((r) => r.id === 'WI-7').declared, false, 'absent metadata is not declared, not ready');
  assert.equal(out.undeclared, 6);
  assert.deepEqual(out.records.find((r) => r.id === 'WI-8').edges.map((e) => e.state), ['satisfied'], 'a scalar field is one edge');
  assert.deepEqual(out.unsupportedStatuses, ['waiting_for_owner']);
  assert.equal(classify('shipped'), 'unsupported');
  assert.equal(classify('shipped', { ...DEFAULT_COMPLETION, completing: ['done', 'shipped'] }), 'completing');
  const declared = explainRelationships([rec('A', 'shipped'), rec('B', 'proposed', { fields: { depends_on: ['A'] } })], {
    completion: { ...DEFAULT_COMPLETION, completing: ['done', 'shipped'] },
  });
  assert.equal(declared.records[1].edges[0].state, 'satisfied');
  assert.match(out.meaning, /does not say the work may proceed/);
  assert.equal(JSON.stringify(out).includes('ready'), true, 'the word appears only in the negation');
  assert.doesNotMatch(JSON.stringify(out), /"state":"ready"|"approved"/);
});

test('Pilot A reports duplicate ids, cycles and archived resolution, and ignores related/epic/branch/prose', () => {
  const records = [
    rec('WI-1', 'planned', { fields: { depends_on: ['WI-2'], related: ['WI-9'], epic: 'WI-8', branch: 'feature/WI-7' } }),
    rec('WI-2', 'planned', { fields: { depends_on: ['WI-3'] } }),
    rec('WI-3', 'done', { path: 'docs/backlog/archive/WI-3.md', fields: { depends_on: ['WI-1'] } }),
    rec('WI-4', 'planned', { fields: { depends_on: ['WI-5'] } }),
    { id: 'WI-5', path: 'docs/backlog/items/WI-5-a.md', status: 'done', fields: {} },
    { id: 'WI-5', path: 'docs/backlog/items/WI-5-b.md', status: 'done', fields: {} },
    rec('WI-9', 'done'),
    rec('WI-8', 'done'),
    rec('WI-7', 'done'),
  ];
  const out = explainRelationships(records);
  assert.deepEqual(out.cycles, [['WI-1', 'WI-2', 'WI-3', 'WI-1']]);
  const one = out.records.find((r) => r.id === 'WI-1');
  assert.equal(one.edges.length, 1, 'related, epic and branch declare nothing');
  assert.equal(one.edges[0].state, 'invalid');
  assert.match(one.edges[0].reason, /^cycle WI-1 → WI-2 → WI-3 → WI-1$/);
  const three = out.records.find((r) => r.id === 'WI-3');
  assert.equal(three.edges[0].cycle, true, 'a satisfied-looking edge on a cycle is still invalid');
  const four = out.records.find((r) => r.id === 'WI-4');
  assert.equal(four.edges[0].state, 'ambiguous');
  assert.deepEqual(four.edges[0].paths, ['docs/backlog/items/WI-5-a.md', 'docs/backlog/items/WI-5-b.md']);
  assert.equal(out.records.find((r) => r.id === 'WI-2').edges[0].paths[0], 'docs/backlog/archive/WI-3.md', 'archived records resolve');
});

test('Pilot A reproduces F-056 through an explicit reference and leaves prose alone', () => {
  const records = [rec('WI-16', 'done', { path: 'docs/backlog/archive/WI-16.md' }), rec('WI-17', 'in_progress'), rec('WI-18', 'accepted'), rec('WI-19', 'odd')];
  const prose = explainSessionReferences('## In progress\n\nWI-16 — trace one run. Also see WI-17.\n', records);
  assert.equal(prose.declared, false);
  assert.deepEqual(prose.references, []);
  assert.deepEqual(prose.contradictions, []);
  assert.deepEqual(prose.mentioned, ['WI-16', 'WI-17'], 'prose mentions are listed, never compared');
  const explicit = explainSessionReferences('## In progress\n\nactive-items: WI-16, WI-17 WI-18\nactive-items: WI-19, WI-99\nWI-17 again in prose.\r\n', records);
  assert.equal(explicit.declared, true);
  assert.deepEqual(
    explicit.references.map((r) => [r.id, r.state]),
    [
      ['WI-16', 'contradiction'],
      ['WI-17', 'consistent'],
      ['WI-18', 'inconsistent'],
      ['WI-19', 'unsupported'],
      ['WI-99', 'unresolved'],
    ],
  );
  assert.deepEqual(explicit.contradictions, ['WI-16']);
  assert.equal(explicit.references[0].paths[0], 'docs/backlog/archive/WI-16.md');
  assert.deepEqual(explicit.mentioned, [], 'a declared id mentioned again in prose is not double-counted');
  assert.match(explicit.meaning, /never compared, gated or aged/);
});

test('Pilot A runs over the real inspector record shape, including the historical F-056 session', (t) => {
  const f = fixture(t, {
    'docs/backlog/items/WI-002.md': item('WI-002', 'Current', 'in_progress', 'depends_on: [WI-001, WI-003]'),
    'docs/backlog/archive/WI-001.md': item('WI-001', 'Finished', 'done'),
    '.ai/session.md': '# Session\n\n## In progress\n\nactive-items: WI-001\n',
  });
  const snapshot = inspectSnapshot(f.root);
  const out = explainRelationships(snapshot.work.items);
  const current = out.records.find((r) => r.id === 'WI-002');
  assert.deepEqual(current.edges.map((e) => [e.target, e.state]), [['WI-001', 'satisfied'], ['WI-003', 'unresolved']]);
  const session = explainSessionReferences(f.read('.ai/session.md'), snapshot.work.items);
  assert.deepEqual(session.contradictions, ['WI-001']);
});

const registryToml = `
[runner]
tiers = ["fast", "full"]

[[gates]]
id = "fast-engine"
kind = "declared"
engine = "link-integrity"
tier = "fast"
why = "fixture"

[[gates]]
id = "full-command"
kind = "command"
command = "node check.cjs"
tier = "full"
why = "fixture"

[[gates]]
id = "untiered"
kind = "command"
command = "node other.cjs"
why = "fixture"

[[gates]]
id = "hook-gate"
kind = "declared"
engine = "shell-safety"
trigger = "pre-tool-use"
why = "fixture"

[[gates]]
id = "census"
kind = "declared"
engine = "imperative-census"
surface = "explain"
why = "fixture"

[[gates]]
id = "orphan-tier"
kind = "command"
command = "node x.cjs"
tier = "nightly"
why = "fixture"
`;
const routesToml = `
[[route]]
paths = ["src/api/**/*.ts", "test/api/**"]
gates = ["fast-engine", "hook-gate"]

[[route]]
paths = ["src/**"]
gates = ["full-command", "census", "retired-gate"]
note = "overlaps the first route on src/api"

[[route]]
paths = ["docs/**/*.md"]
gates = ["fast-engine"]
`;

test('Pilot B routes matched, unmatched, overlapping, renamed, deleted and untracked paths through the real tier rule', (t) => {
  const f = fixture(t, { '.ai/gates.toml': registryToml });
  const reg = loadRepositoryRegistry(f.root);
  const routes = parseRoutes(routesToml);
  assert.equal(normalizePath('.\\src\\api//x.ts'), 'src/api/x.ts');
  const out = routeChanges(routes, reg, [
    { path: 'src/api/users.ts', kind: 'modified' },
    { path: 'src/lib/util.ts', kind: 'added' },
    { path: 'README.md', kind: 'modified' },
    { path: 'docs/guide.md', kind: 'deleted' },
    { path: 'src/api/new-name.ts', from: 'lib/old-name.ts', kind: 'renamed' },
    { path: 'scratch/notes.txt', kind: 'untracked' },
  ]);
  const byPath = Object.fromEntries([...out.matched, ...out.uncovered].map((m) => [m.path, m]));
  assert.deepEqual(byPath['src/api/users.ts'].gates, ['fast-engine', 'hook-gate', 'full-command', 'census', 'retired-gate']);
  assert.equal(byPath['src/api/users.ts'].overlapping, true);
  assert.deepEqual(byPath['src/lib/util.ts'].routes, [1]);
  assert.deepEqual(out.uncovered.map((u) => u.path), ['README.md', 'scratch/notes.txt']);
  assert.equal(byPath['docs/guide.md'].kind, 'deleted');
  assert.match(byPath['docs/guide.md'].note, /still apply/);
  assert.equal(byPath['src/api/new-name.ts'].from, 'lib/old-name.ts');
  assert.match(byPath['scratch/notes.txt'].note, /^Untracked:/, 'an uncovered untracked path keeps its Git note');
  assert.equal(out.targets['retired-gate'].state, 'missing');
  assert.equal(out.targets['hook-gate'].state, 'hook');
  assert.equal(out.targets['census'].state, 'explain');
  assert.equal(out.targets['fast-engine'].command, null, 'a declared gate need not have a command field');
  assert.deepEqual(out.notRunnable.map((n) => [n.id, n.state]), [['hook-gate', 'hook'], ['census', 'explain'], ['retired-gate', 'missing']]);
  assert.deepEqual(out.handoff, {
    tier: 'full',
    command: 'check full',
    matchedGates: ['fast-engine', 'full-command'],
    additionalGates: ['untiered'],
    note: "Tiers are cumulative levels (ADR-0008): 'full' also runs every gate at or below it and every untiered gate.",
  });
  assert.ok(!JSON.stringify(out).includes('node check.cjs --only'), 'no invented per-gate command');
  assert.deepEqual(out.unroutedGates, ['untiered', 'orphan-tier'], 'runner gates no route names are the declaration\'s gap');
  assert.equal(routeChanges(routes, reg, [{ path: 'docs/a.md', kind: 'modified' }]).handoff.command, 'check fast');
  assert.equal(routeChanges(routes, reg, [{ path: 'README.md', kind: 'modified' }]).handoff.tier, null);
  assert.equal(handoffFor(['orphan-tier'], reg).command, 'check', 'an undeclared tier cannot be ordered, so the default operation is the handoff');
  assert.equal(classifyTargets(['orphan-tier'], reg)['orphan-tier'].undeclaredTier, true);
  assert.equal(JSON.stringify(out).includes('sufficient'), true);
  assert.equal(f.read('.ai/gates.toml').includes('executed'), false);
});

test('Pilot B derives the instruction matrix and the explanation from one declaration; editing it changes both', (t) => {
  const f = fixture(t, { '.ai/gates.toml': registryToml });
  const reg = loadRepositoryRegistry(f.root);
  const routes = parseRoutes(routesToml);
  const matrix = renderMatrix(routes, reg);
  assert.match(matrix, /^\| Change surface \| Run \|\n\| --- \| --- \|\n/);
  assert.match(matrix, /\| `src\/api\/\*\*\/\*\.ts`, `test\/api\/\*\*` \| `node \.ai\/rungs\.mjs check fast` — for `fast-engine`; not run by check: `hook-gate` \(hook\) \|/);
  assert.match(matrix, /`node \.ai\/rungs\.mjs check full` — for `full-command`; not run by check: `census` \(explain\), `retired-gate` \(missing\)/);
  assert.match(matrix, /\| anything \| `node \.ai\/rungs\.mjs check` \|$/);
  const edited = parseRoutes(routesToml.replace('gates = ["fast-engine"]\n', 'gates = ["full-command"]\n'));
  assert.match(renderMatrix(edited, reg), /\| `docs\/\*\*\/\*\.md` \| `node \.ai\/rungs\.mjs check full` — for `full-command` \|/);
  assert.equal(routeChanges(edited, reg, [{ path: 'docs/a.md', kind: 'modified' }]).handoff.command, 'check full');
  assert.throws(() => parseRoutes('[[route]]\npaths = []\ngates = ["x"]\n'), /non-empty string arrays/);
  assert.throws(() => parseRoutes('route = "x"'), /array of \[\[route\]\]/);
});

test('Pilot B reads Git changes read-only, including renames and untracked files, and writes nothing', (t) => {
  const f = fixture(t, { 'a.txt': 'a', 'b.txt': 'b', 'keep.txt': 'k' });
  const git = (args) => execFileSync('git', ['-C', f.root, ...args], { encoding: 'utf8', stdio: 'pipe' });
  git(['init', '-q']);
  git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'add', '.']);
  git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'base']);
  f.write('a.txt', 'changed');
  git(['mv', 'b.txt', 'c.txt']);
  git(['rm', '-q', 'keep.txt']);
  f.write('new.txt', 'untracked');
  const changes = readGitChanges(f.root, 'HEAD');
  assert.deepEqual(
    changes.map((c) => [c.kind, c.path, c.from ?? null]).sort(),
    [
      ['deleted', 'keep.txt', null],
      ['modified', 'a.txt', null],
      ['renamed', 'c.txt', 'b.txt'],
      ['untracked', 'new.txt', null],
    ],
  );
  assert.equal(git(['status', '--porcelain']).includes('??'), true, 'reading changed nothing');
  assert.equal(git(['log', '--oneline']).trim().split('\n').length, 1);
});
