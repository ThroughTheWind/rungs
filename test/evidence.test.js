import { test } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, truncateSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import assert from './assert.js';
import { runGates } from '../src/check.ts';
import { blockerClaims } from '../src/engines2.ts';
import { selectEngineTable } from '../src/engine-table.ts';
import { collectEvidence, LEDGER_PATH, treeState } from '../src/evidence.ts';

const root = resolve(import.meta.dirname, '..');
const plain = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
const cli = (args, env = {}) =>
  spawnSync(process.execPath, [join(root, 'src', 'cli.ts'), ...args], { encoding: 'utf8', env: { ...process.env, CI: '', ...env } });

function repo(t, files = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'rungs-evidence-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const write = (rel, text) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  };
  for (const [rel, text] of Object.entries(files)) write(rel, text);
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: 'pipe' }).trim();
  const init = () => {
    git('init', '-q', '-b', 'main');
    git('config', 'user.email', 'fixture@rungs.local');
    git('config', 'user.name', 'fixture');
  };
  const rows = () => readFileSync(join(dir, LEDGER_PATH), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  return { dir, write, git, init, rows };
}

const RUNNER = '[runner]\ntiers = ["fast", "full"]\nledger = true\nfast_budget_ms = 30000\n';
const command = (id, tier = 'fast', run = 'node -e 0') => `\n[[gates]]\nid = "${id}"\nkind = "command"\ntier = "${tier}"\ncommand = "${run}"\n`;
const declared = (id, engine, table) => `\n[[gates]]\nid = "${id}"\nkind = "declared"\nengine = "${engine}"\ntable = "${table}"\ntier = "fast"\n`;
const BACKLOG_GATES = RUNNER + declared('backlog-ids', 'id-integrity', 'backlog/ids.toml') + declared('backlog-stale-blocker', 'id-integrity', 'backlog/ids.toml');
const item = (id, status) => `---\nid: ${id}\nstatus: ${status}\n---\n`;

// ── WI-111 ────────────────────────────────────────────────────────────────────

test('each backlog id gate reports only its own rule, and a violation of one fails exactly one (EVO-401)', (t) => {
  const f = repo(t, {
    '.ai/gates.toml': BACKLOG_GATES,
    'docs/backlog/items/WI-001-a.md': item('WI-001', 'done'),
    'docs/plan.md': 'The mapper is blocked on WI-001.\n',
  });
  const status = () => Object.fromEntries(runGates(f.dir).map((r) => [r.id, r]));

  let runs = status();
  assert.equal(runs['backlog-ids'].status, 'pass');
  assert.equal(runs['backlog-stale-blocker'].status, 'fail');
  assert.deepEqual(runs['backlog-stale-blocker'].findings, [{ file: 'docs/plan.md', message: 'claims to be blocked on WI-001, which is done' }]);
  assert.ok(runs['backlog-stale-blocker'].examined > 0);

  f.write('docs/plan.md', 'Nothing waits.\n');
  f.write('docs/backlog/items/WI-001-b.md', item('WI-001', 'done'));
  f.write('docs/backlog/BACKLOG.md', '<!-- NEXT-ID: WI-001 -->\n');
  runs = status();
  assert.equal(runs['backlog-stale-blocker'].status, 'pass');
  assert.equal(runs['backlog-ids'].findings.length, 2, 'the duplicate and the spent marker');
});

test('an id table with no named blocker owner still evaluates both rules, as a table frozen earlier does', () => {
  const legacy = { kinds: {}, stale_blocker: { phrases: ['blocked on'] } };
  assert.equal(selectEngineTable(legacy, 'id-integrity', 'backlog-ids'), legacy);
  const owned = { kinds: {}, stale_blocker: { id: 'backlog-stale-blocker', phrases: ['blocked on'] } };
  assert.equal('stale_blocker' in selectEngineTable(owned, 'id-integrity', 'backlog-ids'), false);
  assert.equal(selectEngineTable(owned, 'id-integrity', 'backlog-stale-blocker').rule, 'stale-blocker');
});

test('the linear blocker scan yields exactly what the replaced expression matched', () => {
  const words = ['blocked on', 'Blocked By', 'pending', 'WI-1', 'wi-22', 'was', 'not', '\n', '\r', '\u2028', '  ', 'x', '-', 'é',
    'lorem ipsum dolor sit amet', 'unblocked on', 'blocked on WI-7', 'blocked on WI-8 ', 'a'.repeat(58), '.'];
  let seed = 7;
  const next = (n) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  let claims = 0;
  for (let k = 0; k < 20_000; k++) {
    let text = '';
    for (let i = 1 + next(14); i > 0; i--) text += words[next(words.length)] + (next(3) ? ' ' : '');
    for (const phrase of ['blocked on', 'blocked by', 'pending']) {
      for (const window of [60, 5]) {
        const before = [...text.matchAll(new RegExp(`(.{0,${window}})\\b${phrase}\\b\\s+([A-Z]{1,6}-\\d{1,4})`, 'gi'))].map((m) => ({ id: m[2], lead: m[1] }));
        claims += before.length;
        assert.deepEqual(blockerClaims(text, phrase, window), before, JSON.stringify(text));
      }
    }
  }
  assert.ok(claims > 1000, `${claims} claims compared`);
});

// ── WI-112 ────────────────────────────────────────────────────────────────────

test('module-commands-exist refuses text that calls plain check the fast tier (EVO-402)', (t) => {
  const f = repo(t);
  for (const part of ['scripts', 'src', 'modules']) cpSync(join(root, part), join(f.dir, part), { recursive: true });
  f.write('package.json', '{"type":"module"}');
  const run = () => spawnSync(process.execPath, [join(f.dir, 'scripts', 'check-module-commands.mjs')], { encoding: 'utf8' });
  assert.equal(run().status, 0, run().stderr);
  f.write('modules/gates/files/note.md', '| `node .ai/rungs.mjs check` | The fast tier. Run it constantly |\n');
  assert.equal(run().status, 1);
  assert.match(run().stderr, /plain `check` runs every tier/);
  f.write('modules/gates/files/note.md', '`node .ai/rungs.mjs check` runs everything — fast tier\nconstantly, full tier at a boundary.\n');
  assert.equal(run().status, 1, 'a wrapped sentence is read whole');
  f.write('modules/gates/files/note.md', 'Run `node .ai/rungs.mjs check` at a boundary. The fast tier is `node .ai/rungs.mjs check fast`.\n');
  assert.equal(run().status, 0, run().stderr);
});

// ── WI-113 ────────────────────────────────────────────────────────────────────

const RUN_KEYS = ['kind', 'v', 'run', 'tier', 'ms', 'rungs', 'requested', 'gates', 'head', 'dirty', 'untracked', 'os', 'node', 'surface', 'ci'];

test('a check appends exactly one run row holding only the allowed fields (EVO-101, EVO-102)', (t) => {
  const f = repo(t, { '.ai/gates.toml': RUNNER + command('a') + command('b', 'full'), '.gitignore': '.ai/.gate-ledger.jsonl\n' });
  f.init();
  f.git('add', '-A');
  f.git('commit', '-qm', 'seed');

  assert.equal(cli(['check', f.dir]).status, 0);
  let rows = f.rows();
  assert.equal(rows.length, 3);
  assert.deepEqual(Object.keys(rows[0]), ['at', 'run', 'id', 'status', 'ms', 'examined', 'tier'], 'gate rows are unchanged (EVO-103)');
  const row = rows[2];
  assert.deepEqual(Object.keys(row), RUN_KEYS, 'a new field needs a decision (ADR-0012)');
  assert.equal(row.run, rows[0].run);
  assert.equal(row.head, f.git('rev-parse', 'HEAD'));
  assert.deepEqual(
    { ...row, run: 0, ms: 0, head: 0 },
    { kind: 'run', v: 1, run: 0, tier: '(run)', ms: 0, rungs: JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version,
      requested: 'all', gates: 2, head: 0, dirty: false, untracked: false, os: process.platform,
      node: Number(process.versions.node.split('.')[0]), surface: 'cli', ci: false },
  );
  assert.equal(JSON.stringify(row).includes(f.dir), false, 'no path');

  assert.equal(cli(['check', f.dir, 'fast'], { CI: 'true' }).status, 0);
  rows = f.rows();
  assert.equal(rows.length, 5);
  assert.equal(rows[4].requested, 'fast');
  assert.equal(rows[4].gates, 1);
  assert.equal(rows[4].ci, true);
});

test('tree state is read for every shape of checkout, and unknown is null', (t) => {
  const f = repo(t, { 'a.txt': 'a\n' });
  assert.deepEqual(treeState(f.dir), { head: null, dirty: null, untracked: null }, 'not a repository');
  f.init();
  assert.deepEqual(treeState(f.dir), { head: null, dirty: false, untracked: true }, 'no commit yet');
  f.git('add', '-A');
  f.git('commit', '-qm', 'seed');
  const head = f.git('rev-parse', 'HEAD');
  assert.deepEqual(treeState(f.dir), { head, dirty: false, untracked: false }, 'clean');
  f.write('a.txt', 'b\n');
  assert.deepEqual(treeState(f.dir), { head, dirty: true, untracked: false }, 'modified');
  f.git('add', '-A');
  assert.deepEqual(treeState(f.dir), { head, dirty: true, untracked: false }, 'staged');
  f.git('checkout', '-qf', 'HEAD');
  f.git('checkout', '-q', '--detach');
  f.write('new.txt', 'n\n');
  assert.deepEqual(treeState(f.dir), { head, dirty: false, untracked: true }, 'detached, untracked');
});

test('a ledger that cannot be written, or is off, leaves the verdict alone (EVO-105)', (t) => {
  const f = repo(t, { '.ai/gates.toml': RUNNER + command('a') });
  mkdirSync(join(f.dir, LEDGER_PATH));
  const blocked = cli(['check', f.dir]);
  assert.equal(blocked.status, 0, blocked.stderr);
  assert.match(blocked.stderr, /could not be written/);
  assert.match(plain(blocked.stdout), /1 pass/);
  rmSync(join(f.dir, LEDGER_PATH), { recursive: true });

  f.write('.ai/gates.toml', RUNNER.replace('ledger = true', 'ledger = false') + command('a'));
  assert.equal(cli(['check', f.dir]).status, 0);
  assert.throws(() => statSync(join(f.dir, LEDGER_PATH)), /ENOENT/);
});

// ── WI-114 ────────────────────────────────────────────────────────────────────

const gateRow = (id, i, extra = {}) =>
  JSON.stringify({ at: '2026-09-01', run: `2026-09-01T00:00:${String(i).padStart(2, '0')}.000Z`, id, status: 'pass', ms: 10, examined: 1, tier: 'fast', ...extra });

test('doctor --evidence gives counts, cost and sample sizes, and withholds what a small sample cannot say', (t) => {
  const lines = [];
  for (let i = 0; i < 10; i++) lines.push(gateRow('slow', i, { ms: (i + 1) * 100, status: i === 4 ? 'fail' : 'pass' }));
  for (let i = 0; i < 4; i++) lines.push(gateRow('few', i, { status: i ? 'pass' : 'error' }));
  lines.push(gateRow('once', 1));
  lines.push(JSON.stringify({ at: '2026-08-01', id: 'gone', status: 'pass', ms: 5, examined: 0 }), JSON.stringify({ at: '2026-08-02', id: 'gone', status: 'pass', ms: 5 }), JSON.stringify({ at: '2026-08-02', id: 'gone', status: 'pass', ms: 5 }));
  lines.push('not json', '{"alien":true}', '{"kind":"run","v":99,"run":"x"}');
  lines.push(JSON.stringify({ kind: 'run', v: 1, run: '2026-09-01T00:00:01.000Z', head: 'a'.repeat(40), dirty: true, untracked: false, ci: true }));
  const f = repo(t, {
    '.ai/gates.toml': RUNNER + command('slow') + command('few', 'fast', 'node -e 1') + command('once', 'fast', 'node -e 2') + command('new', 'fast', 'node -e 3') + command('new-twin', 'fast', 'node -e 3'),
    [LEDGER_PATH]: `${lines.join('\n')}\n`,
  });
  const e = collectEvidence(f.dir);
  const gate = (id) => e.gates.find((g) => g.id === id);
  assert.deepEqual(gate('slow'), {
    id: 'slow', registered: true, runs: 10, fired: 1, couldNotRun: 0, timedOut: 0, lastFired: '2026-09-01T00:00:04.000Z',
    medianMs: 500, p90Ms: 900, maxMs: 1000, totalMs: 5500, share: 5500 / 5565,
  });
  assert.equal(gate('few').medianMs, null);
  assert.equal(gate('few').couldNotRun, 1);
  assert.equal(gate('few').fired, 0, 'an error is not a refusal');
  assert.equal(gate('gone').registered, false);
  assert.deepEqual(e.registeredWithoutRuns, ['new', 'new-twin']);
  assert.deepEqual(e.identical, [['new', 'new-twin']]);
  assert.deepEqual(
    [e.rows, e.unreadable, e.first, e.identifiableRuns, e.rowsWithoutRunId, e.runsWithContext, e.modifiedTreeRuns, e.ciRuns, e.revisions],
    [18, 3, '2026-08-01', 10, 3, 1, 1, 1, 1],
  );

  const digest = () =>
    readdirSync(f.dir, { recursive: true }).sort().map((p) => `${p}:${statSync(join(f.dir, p)).isFile() ? createHash('sha256').update(readFileSync(join(f.dir, p))).digest('hex') : ''}`).join('\n');
  const before = digest();
  const out = cli(['doctor', f.dir, '--evidence']);
  assert.equal(out.status, 0, out.stderr);
  assert.equal(digest(), before, 'read-only (EVO-201)');
  const text = plain(out.stdout);
  assert.match(text, /slow\s+10\s+1\s+0\s+2026-09-01\s+500\s+900\s+1,000\s+98\.8%/);
  assert.match(text, /few\s+4\s+0\s+1\s+—\s+—\s+—\s+10/);
  assert.match(text, /withheld below 10 runs/);
  assert.match(text, /Too few runs to describe \(under 3\): once/);
  assert.match(text, /no recorded run: new, new-twin/);
  assert.match(text, /new = new-twin/);
  assert.match(text, /cloud sessions, other worktrees and other machines are absent/);
  assert.doesNotMatch(text, /\b(score|grade|health|should be removed)\b/i, 'EVO-205');
});

test('doctor --evidence names an absent, disabled and wholly unreadable ledger', (t) => {
  const f = repo(t, { '.ai/gates.toml': RUNNER + command('a') });
  assert.match(plain(cli(['doctor', f.dir, '--evidence']).stdout), /No ledger in this checkout yet/);
  f.write(LEDGER_PATH, 'x\n');
  assert.match(plain(cli(['doctor', f.dir, '--evidence']).stdout), /no readable gate rows \(1 unreadable row\)/);
  rmSync(join(f.dir, LEDGER_PATH));
  f.write('.ai/gates.toml', RUNNER.replace('ledger = true', 'ledger = false') + command('a'));
  assert.match(plain(cli(['doctor', f.dir, '--evidence']).stdout), /The ledger is off/);
});

test('gates sharing one rule are named as identical, and the separated backlog gates are not (EVO-204)', (t) => {
  const f = repo(t, { '.ai/gates.toml': BACKLOG_GATES });
  assert.deepEqual(collectEvidence(f.dir).identical, []);
  f.write('.ai/gates.toml', RUNNER + declared('gates-frontmatter-valid', 'frontmatter-schema', 'gates/structural.toml') + declared('gates-rules-declare-enforcement', 'frontmatter-schema', 'gates/structural.toml'));
  assert.deepEqual(collectEvidence(f.dir).identical, [['gates-frontmatter-valid', 'gates-rules-declare-enforcement']], 'F-071');
});

test('--from adds exactly the runs another checkout recorded, once (EVO-206)', (t) => {
  const there = repo(t, { '.ai/gates.toml': RUNNER + command('a') + command('b') });
  const here = repo(t, { '.ai/gates.toml': RUNNER + command('a') + command('b') });
  for (const f of [there, there, here]) assert.equal(cli(['check', f.dir]).status, 0);
  const other = join(there.dir, LEDGER_PATH);

  const once = collectEvidence(here.dir, [other]);
  assert.deepEqual([once.rows, once.identifiableRuns, once.runsWithContext], [6, 3, 3]);
  assert.deepEqual(once.added, [{ path: other, runs: 2, repeated: 0, withoutRunId: 0 }]);

  // Downloaded artifacts: one folder each, holding copies under other names.
  here.write('kept/one/.gate-ledger.jsonl', readFileSync(other, 'utf8'));
  here.write('kept/two/copy.jsonl', readFileSync(other, 'utf8').replaceAll('\n', '\r\n'));
  here.write('kept/two/notes.txt', 'not read');
  const twice = collectEvidence(here.dir, [other, join(here.dir, 'kept')]);
  assert.equal(twice.rows, 6);
  assert.deepEqual(twice.added.map((a) => [a.runs, a.repeated]), [[2, 0], [0, 2], [0, 2]]);
  assert.deepEqual(twice.gates, once.gates, 'reading a run again changes nothing');

  const before = readFileSync(join(here.dir, LEDGER_PATH), 'utf8');
  const out = cli(['doctor', here.dir, '--evidence', '--from', other, `--from=${join(here.dir, 'kept')}`]);
  assert.equal(out.status, 0, out.stderr);
  assert.equal(readFileSync(join(here.dir, LEDGER_PATH), 'utf8'), before, 'nothing is imported into the local ledger');
  assert.match(plain(out.stdout), /\+ 2 runs from /);
  assert.match(plain(out.stdout), /2 runs already counted/);
  assert.match(plain(out.stdout), /Only this checkout and the files you named are included/);

  rmSync(join(here.dir, LEDGER_PATH));
  assert.equal(collectEvidence(here.dir, [other]).rows, 4, 'a checkout with no ledger of its own can still read one');
});

test('--from leaves out what it cannot settle, and says so', (t) => {
  const f = repo(t, { '.ai/gates.toml': RUNNER + command('a'), [LEDGER_PATH]: `${gateRow('a', 1)}\n${gateRow('a', 2)}\n` });
  f.write('other.jsonl', `${gateRow('a', 2, { status: 'fail' })}\n${gateRow('a', 3)}\n${JSON.stringify({ at: '2026-08-01', id: 'a', status: 'pass', ms: 1 })}\n`);
  const e = collectEvidence(f.dir, [join(f.dir, 'other.jsonl')]);
  assert.deepEqual(e.conflicts, ['2026-09-01T00:00:02.000Z']);
  assert.equal(e.rows, 2, 'neither copy of the conflicting run counts, nor the row that names no run');
  assert.equal(e.added[0].withoutRunId, 1);
  const text = plain(cli(['doctor', f.dir, '--evidence', '--from', join(f.dir, 'other.jsonl')]).stdout);
  assert.match(text, /1 run left out: the same run id appears with different contents/);
  assert.match(text, /1 older row left out/);
});

test('--from refuses an unusable file by name', (t) => {
  const f = repo(t, {
    '.ai/gates.toml': RUNNER + command('a'),
    'cut.jsonl': `${gateRow('a', 1)}\n${gateRow('a', 2).slice(0, 40)}`,
    'alien.jsonl': '{"hello":"world"}\n',
    'newer.jsonl': `${gateRow('a', 1)}\n{"kind":"run","v":2,"run":"x"}\n`,
    'empty.jsonl': '\n',
    'none/readme.txt': 'x',
  });
  truncateSync(join(f.dir, 'empty.jsonl'), 0);
  writeFileSync(join(f.dir, 'big.jsonl'), '');
  truncateSync(join(f.dir, 'big.jsonl'), 65 * 1024 * 1024);
  for (const [name, why] of [
    ['cut.jsonl', /cut\.jsonl:2: not a gate ledger row/],
    ['alien.jsonl', /alien\.jsonl:1: not a gate ledger row/],
    ['newer.jsonl', /newer\.jsonl:2: written by a newer Rungs/],
    ['empty.jsonl', /empty\.jsonl: holds no gate results/],
    ['big.jsonl', /big\.jsonl: \d+ bytes is over/],
    ['none', /none: no \.jsonl file/],
    ['absent.jsonl', /absent\.jsonl: no such file/],
  ]) {
    const out = cli(['doctor', f.dir, '--evidence', '--from', join(f.dir, name)]);
    assert.equal(out.status, 1, name);
    assert.match(plain(out.stdout), why);
  }
  const alone = cli(['doctor', f.dir, '--from', join(f.dir, 'cut.jsonl')]);
  assert.equal(alone.status, 1);
  assert.match(alone.stderr, /Add --evidence/);
  assert.match(plain(cli(['doctor', f.dir, '--evidence', '--from']).stdout), /--from expects a value/);
});

test('a 20,000-row ledger is read well inside the two-second budget (EVO-903)', (t) => {
  const f = repo(t, { '.ai/gates.toml': RUNNER + command('a'), [LEDGER_PATH]: `${Array.from({ length: 20_000 }, (_, i) => gateRow(`g${i % 30}`, i % 60)).join('\n')}\n` });
  const started = performance.now();
  assert.equal(collectEvidence(f.dir).rows, 20_000);
  assert.ok(performance.now() - started < 2000);
});
