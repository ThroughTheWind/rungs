import { test } from 'node:test';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from './assert.js';
import { ledgerQuestions, runGates, runGatesObserved } from '../src/check.ts';
import { supervisorArgs } from '../src/command-limit.ts';
import { collectEvidence } from '../src/evidence.ts';

const root = resolve(import.meta.dirname, '..');
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

/** Starts a child and that child a grandchild; the grandchild proves it is alive by writing. */
const TREE = `
import { spawn } from 'node:child_process';
import { appendFileSync } from 'node:fs';
const depth = Number(process.argv[2] ?? 2);
if (depth) spawn(process.execPath, [import.meta.filename, String(depth - 1)], { stdio: 'inherit' });
else setInterval(() => appendFileSync('heartbeat', '.'), 50);
setTimeout(() => {}, 120000);
`;

function repo(t, gates, files = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'rungs-limit-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  mkdirSync(join(dir, '.ai'));
  const toml = gates.map((g) => `\n[[gates]]\n${Object.entries({ kind: 'command', tier: 'fast', ...g }).map(([k, v]) => `${k} = ${typeof v === 'string' ? JSON.stringify(v) : v}`).join('\n')}\n`);
  writeFileSync(join(dir, '.ai', 'gates.toml'), `[runner]\ntiers = ["fast"]\nledger = true\n${toml.join('')}`);
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

async function assertTreeStopped(dir) {
  const beat = join(dir, 'heartbeat');
  assert.ok(existsSync(beat), 'the grandchild was running before the limit');
  await pause(300);
  const size = statSync(beat).size;
  await pause(700);
  assert.equal(statSync(beat).size, size, 'and nothing writes after it');
}

const summary = (runs) => runs.map(({ id, status, reason }) => ({ id, status, reason }));

for (const [name, run] of [
  ['the command line runner', (dir) => runGates(dir)],
  ['the interface runner', (dir) => runGatesObserved(dir, undefined)],
])
  test(`${name} stops a timed-out gate and every process below it (EVO-403)`, async (t) => {
    const dir = repo(t, [{ id: 'hung', command: 'node tree.mjs', timeout_ms: 4000 }, { id: 'after', command: 'node -e 0' }], { 'tree.mjs': TREE });
    const started = performance.now();
    const runs = await run(dir);
    assert.ok(performance.now() - started < 30_000, 'it did not wait for the command');
    assert.deepEqual(summary(runs), [
      { id: 'hung', status: 'error', reason: 'timeout' },
      { id: 'after', status: 'pass', reason: undefined },
    ]);
    assert.match(runs[0].findings[0].message, /stopped after its 4000 ms limit/);
    await assertTreeStopped(dir);
  });

test('stopping the supervisor stops the command it owns', { skip: process.platform === 'win32' && 'taskkill /T from the caller covers Windows' }, async (t) => {
  const dir = repo(t, [], { 'tree.mjs': TREE });
  const child = spawn(process.execPath, supervisorArgs('node tree.mjs', 60_000), { cwd: dir, stdio: ['ignore', 'pipe', 'pipe', 'pipe'] });
  for (let i = 0; i < 100 && !existsSync(join(dir, 'heartbeat')); i++) await pause(100);
  child.kill('SIGTERM');
  await new Promise((done) => child.on('close', done));
  await assertTreeStopped(dir);
});

test('a limit that is not reached changes no verdict and no diagnostic', async (t) => {
  const files = {
    'refuse.mjs': "process.stdout.write('out\\n'); process.stderr.write('err é\\n'); process.exitCode = 124;",
    'loud.mjs': "process.stdout.write('x'.repeat(3 * 1024 * 1024));",
  };
  const commands = [['ok', 'node -e 0'], ['refuses', 'node refuse.mjs']];
  const plain = runGates(repo(t, commands.map(([id, command]) => ({ id, command })), files));
  const limitedRepo = repo(t, commands.map(([id, command]) => ({ id, command, timeout_ms: 60_000 })), files);
  const strip = (runs) => runs.map(({ ms, ...run }) => run);
  assert.deepEqual(strip(runGates(limitedRepo)), strip(plain));
  assert.deepEqual(strip(await runGatesObserved(limitedRepo, undefined)), strip(plain));
  assert.equal(plain[1].status, 'fail', 'exit 124 is a refusal like any other');

  const loud = repo(t, [{ id: 'loud', command: 'node loud.mjs', timeout_ms: 60_000 }], files);
  for (const runs of [runGates(loud), await runGatesObserved(loud, undefined)]) {
    assert.equal(runs[0].status, 'fail');
    assert.match(runs[0].findings.at(-1).message, /exceeded the 1048576-byte limit/);
  }
});

test('timeout, missing command and refusal are three records, and all three block (EVO-104)', (t) => {
  const dir = repo(t, [
    { id: 'slow', command: 'node -e "setTimeout(() => {}, 60000)"', timeout_ms: 1500 },
    { id: 'missing', command: 'rungs-no-such-command' },
    { id: 'missing-limited', command: 'rungs-no-such-command', timeout_ms: 60_000 },
    { id: 'refuses', command: 'node -e "process.exit(1)"' },
  ]);
  const run = spawnSync(process.execPath, [join(root, 'src', 'cli.ts'), 'check', dir], { encoding: 'utf8' });
  assert.equal(run.status, 1);
  const rows = readFileSync(join(dir, '.ai', '.gate-ledger.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((r) => r.kind !== 'run');
  // cmd.exe answers 1 for a missing command, which a refusal also uses.
  const missing = process.platform === 'win32' ? ['fail', undefined] : ['error', 'could-not-start'];
  assert.deepEqual(rows.map((r) => [r.id, r.status, r.reason]), [
    ['slow', 'error', 'timeout'],
    ['missing', ...missing],
    ['missing-limited', ...missing],
    ['refuses', 'fail', undefined],
  ]);
  assert.equal('reason' in rows[3], false, 'an ordinary row keeps its shape (EVO-103)');

  const gate = Object.fromEntries(collectEvidence(dir).gates.map((g) => [g.id, g]));
  assert.deepEqual([gate.slow.fired, gate.slow.couldNotRun, gate.slow.timedOut], [0, 1, 1]);
  assert.deepEqual([gate.refuses.fired, gate.refuses.couldNotRun], [1, 0]);
});

test('an unusable limit blocks by name instead of being ignored', (t) => {
  const dir = repo(t, [
    { id: 'zero', command: 'node -e 0', timeout_ms: 0 },
    { id: 'text', command: 'node -e 0', timeout_ms: '30s' },
    { id: 'huge', command: 'node -e 0', timeout_ms: 2 ** 31 },
    { id: 'declared', kind: 'declared', engine: 'x', table: 'y', timeout_ms: 5 },
  ]);
  const runs = runGates(dir);
  assert.deepEqual(runs.map((r) => r.status), ['error', 'error', 'error', 'error']);
  assert.match(runs[0].findings[0].message, /whole number of milliseconds/);
  assert.match(runs[3].findings[0].message, /only to a command gate/);
});

test('a gate that only ever timed out is not reported as one that never fired', (t) => {
  const dir = repo(t, [{ id: 'slow', command: 'x' }]);
  const row = (run) => JSON.stringify({ at: '2026-12-30', run, id: 'slow', status: 'error', ms: 5, examined: 0, tier: 'fast', reason: 'timeout' });
  writeFileSync(join(dir, '.ai', '.gate-ledger.jsonl'), `${['a', 'b', 'c'].map(row).join('\n')}\n`);
  assert.deepEqual(ledgerQuestions(dir, []).neverFired, []);
});
