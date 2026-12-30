/**
 * A `command` gate with `timeout_ms` runs under this small parent process
 * (EVO-403). `execSync`'s own timeout stops only the shell and leaves the tool
 * the shell started, so something has to own the whole process tree, and the
 * synchronous runner cannot do that while it is blocked.
 *
 * It is source text passed to `node -e`, not a file, so the ejected runner stays
 * one self-contained bundle and nothing has to be located at run time. The
 * verdict comes back on file descriptor 3: no exit code is free to mean "timed
 * out", because a validator may use any of them.
 *
 * POSIX stops the process group; Windows asks `taskkill` for the tree. Either
 * way a process that deliberately detached itself is out of reach.
 */
const SUPERVISOR = `
const { spawn, spawnSync } = require('node:child_process');
const { writeSync } = require('node:fs');
const [command, limit, cap] = process.argv.slice(1);
const windows = process.platform === 'win32';
const child = spawn(command, { shell: true, detached: !windows, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
let stopped = null, finished = false;
const stopTree = () => {
  if (!child.pid) return;
  if (windows) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 5000 });
  else try { process.kill(-child.pid, 'SIGKILL'); } catch {}
};
const finish = (status, signal, error) => {
  if (finished) return;
  finished = true;
  writeSync(3, JSON.stringify({ stopped, status, signal, error }));
  process.exit(0);
};
const stop = (why) => {
  if (stopped) return;
  stopped = why;
  stopTree();
  setTimeout(() => finish(null, null), 2000);
};
for (const [stream, fd] of [[child.stdout, 1], [child.stderr, 2]]) {
  let left = Number(cap);
  stream.on('data', (chunk) => {
    const kept = chunk.subarray(0, left);
    left -= kept.length;
    for (let at = 0; at < kept.length; ) {
      try { at += writeSync(fd, kept, at); } catch (error) { if (error.code !== 'EAGAIN') break; }
    }
    if (kept.length < chunk.length) stop('overflow');
  });
}
const timer = setTimeout(() => stop('timeout'), Number(limit));
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => { stopTree(); process.exit(1); });
child.on('error', (error) => finish(null, null, error.code));
child.on('close', (status, signal) => { clearTimeout(timer); finish(status, signal); });
`;

/** What the supervisor reports. `null` text means it never got to report. */
export interface LimitedResult {
  stopped: 'timeout' | 'overflow' | null;
  status: number | null;
  signal: string | null;
  error?: string;
}

/** `execSync`'s existing per-stream default, applied the same way under a limit. */
export const MAX_COMMAND_OUTPUT = 1024 * 1024;

/** Node's timers wrap above this and would fire at once. */
const MAX_LIMIT_MS = 2 ** 31 - 1;

export function supervisorArgs(command: string, limitMs: number): string[] {
  return ['--input-type=commonjs', '-e', SUPERVISOR, command, String(limitMs), String(MAX_COMMAND_OUTPUT)];
}

export function readReport(text: string): LimitedResult | null {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The problem with a declared limit, or null when it is absent or usable. */
export function limitProblem(gate: { kind: string; command?: string; timeout_ms?: unknown }): string | null {
  const limit = gate.timeout_ms;
  if (limit === undefined) return null;
  if (gate.kind !== 'command' || !gate.command) return 'timeout_ms applies only to a command gate';
  return Number.isInteger(limit) && (limit as number) > 0 && (limit as number) <= MAX_LIMIT_MS
    ? null
    : `timeout_ms must be a whole number of milliseconds from 1 to ${MAX_LIMIT_MS}`;
}
