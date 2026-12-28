/**
 * `module-commands-exist` — every command a module tells a repo to run must be a
 * command the CLI actually dispatches.
 *
 * The `concurrency` module documented four commands that did not exist —
 * `session start`, `land`, `preflight`, `worktrees` — for weeks, in a table
 * headed "The loop", with no note anywhere that they were unimplemented. One of
 * the files was `fragments/AGENTS.md`, which merges into the consumer's *agent*
 * entry document, so an agent was instructed to run them and told "never
 * `git merge` by hand" (F-026). WI-062 built them; this stops the next one.
 *
 * **Both sides are derived and reconciled.** Dispatch comes from the
 * `switch (cmd)` in `src/cli.ts`, help claims come from the dependency-free
 * `COMMANDS` authority, and subcommands come from the guards inside the switch.
 * Neither side can silently drift the way a hand-kept list would — which is the
 * failure this exists to catch, one level up.
 *
 * Five things are checked, and the second through fourth were added after the first
 * version missed a live defect:
 *
 *   1. **Commands.** In `.md`/`.toml`, code-span mentions only — prose says
 *      "rungs installs modules" and that is not a command claim.
 *   2. **Template files.** Anything else under `modules/` is a file that gets
 *      *executed*, so a bare `rungs …`, `npx @rungs/cli …`, or
 *      `node .ai/rungs.mjs …` in it is a command claim with no backticks to look
 *      for. The `ci` module's workflow shipped
 *      `check --tier full --reporter github` to three of five profiles and the
 *      first version of this gate could not see it (F-030).
 *   3. **Flags**, against the dependency-free `FLAGS` help authority. Both real defects
 *      here were flag defects, not command defects — `--tier` is not a flag and
 *      `--reporter` does not exist, and each was parsed as a positional instead.
 *   4. **Consumer pinning.** A command emitted into a consumer must go through
 *      `.ai/rungs.mjs`; a bare/global command silently bypasses the exact version
 *      that repository reviewed.
 *   5. **What plain `check` runs.** It runs every tier, so text about the fast tier names one.
 *
 * What it still cannot see: any other claim about the *behaviour* of a command that does
 * exist. F-029 is exactly that, and this gate is no help with it.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, resolve } from 'node:path';
import { COMMANDS, FLAGS } from '../src/help.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cli = readFileSync(join(root, 'src', 'cli.ts'), 'utf8');
const problems = [];

// Derived side 1: what the dispatch actually handles.
const commands = new Set([...cli.matchAll(/^\s{2}case '([a-z-]+)':/gm)].map((m) => m[1]));
const helpCommands = new Set(COMMANDS.map(([usage]) => usage.split(' ')[0]));
for (const command of commands) {
  if (!helpCommands.has(command)) {
    problems.push(`src/help.ts: COMMANDS omits dispatched command '${command}'`);
  }
}
for (const command of helpCommands) {
  if (!commands.has(command)) {
    problems.push(`src/help.ts: COMMANDS claims '${command}', but src/cli.ts does not dispatch it`);
  }
}
// `help` never reaches the switch — it is the default branch's success case.
commands.add('help');

// Derived side 2: the fixed subcommand of each command that takes one. Each is
// enforced by a guard of exactly this shape, which is also what makes them
// refusable at all (F-027 was one of these guards being absent).
const subcommands = new Map();
for (const m of cli.matchAll(/case '([a-z]+)': \{\s*\n\s*if \(args\[0\] !== '([a-z]+)'\)/g)) {
  subcommands.set(m[1], m[2]);
}
// `backlog` guards on the same shape but its case body opens differently.
for (const m of cli.matchAll(/case '([a-z]+)': \{\s*\n\s*if \(args\[0\] !== '([a-z]+)'\)/gm)) {
  subcommands.set(m[1], m[2]);
}

// Derived side 3: every flag the parser honours, from the same dependency-free
// `FLAGS` authority the CLI prints. Entries look like `--fast, --full` or
// `--into <path>`.
const flags = new Set();
for (const [entry] of FLAGS) {
  for (const f of entry.split(',')) {
    const name = f.trim().split(/[ =]/)[0];
    if (name.startsWith('--')) flags.add(name);
  }
}

function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

let spans = 0;

/** The table row, or the sentence of a wrapped paragraph, that holds `index`. */
function sentenceAround(text, index) {
  const lineStart = text.lastIndexOf('\n', index - 1) + 1;
  const lineEnd = text.indexOf('\n', index);
  const line = text.slice(lineStart, lineEnd === -1 ? undefined : lineEnd);
  if (line.trimStart().startsWith('|')) return line;
  const before = text.slice(0, index).split(/\n\s*\n|[.!?](?=\s)/).at(-1);
  const after = text.slice(index).split(/\n\s*\n|[.!?](?=\s)/)[0];
  return `${before}${after}`.replace(/\s+/g, ' ');
}

for (const file of walk(join(root, 'modules'))) {
  const text = readFileSync(file, 'utf8');
  const rel = relative(root, file).replace(/\\/g, '/');
  const prose = /\.(md|toml)$/.test(file);
  const emittedToConsumer = /^modules\/[^/]+\/(?:files|fragments|gates|rules|skills)\//.test(rel);

  // Prose needs the backticks to tell a command from a sentence. A template is
  // executed, so the bare string is the claim.
  const pattern = prose
    ? /`(?:npx @rungs\/cli|rungs|node \.ai\/rungs\.mjs) ([a-z][a-z-]*)([^`]*)`/g
    : /(?:npx @rungs\/cli|\brungs|node \.ai\/rungs\.mjs) ([a-z][a-z-]*)([^\n]*)/g;
  const matches = [...text.matchAll(pattern)];
  if (file.endsWith('.toml')) {
    matches.push(
      ...text.matchAll(
        // `generated_by` joined the keys after F-062: a gate table named `rungs design pull` as
        // the producer of a mirror, no such command existed, and this scan read only `command`.
        /^\s*(?:command|install_command|generated_by)\s*=\s*"(?:npx @rungs\/cli|rungs|node \.ai\/rungs\.mjs) ([a-z][a-z-]*)([^"]*)"/gm,
      ),
    );
  }

  for (const m of matches) {
    const [, cmd, rest] = m;
    const viaLauncher = m[0].includes('node .ai/rungs.mjs');
    const line = text.slice(0, m.index).split('\n').length;
    // In a template, `rungs` also appears in prose comments. Only judge a token
    // that is actually a command — anything else is a word in a sentence.
    if (!prose && !commands.has(cmd)) continue;
    spans++;

    if (emittedToConsumer && !viaLauncher) {
      problems.push(`${rel}:${line}: \`rungs ${cmd}\` bypasses the consumer's pinned .ai/rungs.mjs launcher`);
    }

    // Plain `check` runs every tier. A shipped table called it "the fast tier" and told agents to
    // run it constantly, which cost one consumer minutes per run (F-067). A sentence or table row
    // that speaks of the fast tier has to name a tier in the command it gives.
    if (prose && cmd === 'check' && !rest.trim() && /\bfast tier\b/i.test(sentenceAround(text, m.index))) {
      problems.push(`${rel}:${line}: plain \`check\` runs every tier; name the tier (\`check fast\`) where the text means the fast one`);
    }

    if (!commands.has(cmd)) {
      problems.push(`${rel}:${line}: \`rungs ${cmd}\` is not a command the CLI dispatches`);
      continue;
    }

    for (const f of rest.match(/--[a-z][a-z-]*/g) ?? []) {
      const launcherUpgradeSelector = viaLauncher && cmd === 'upgrade' && f === '--to';
      if (!flags.has(f) && !launcherUpgradeSelector) {
        problems.push(`${rel}:${line}: \`rungs ${cmd} … ${f}\` — no such flag; it is parsed as a positional`);
      }
    }

    const required = subcommands.get(cmd);
    if (!required) continue;
    // A bare `rungs backlog` in prose is a reference to the command, not an
    // invocation. Only judge it when a second word is actually present.
    const sub = rest.trim().split(/\s+/)[0] ?? '';
    if (sub && !sub.startsWith('-') && sub !== required) {
      problems.push(`${rel}:${line}: \`rungs ${cmd} ${sub}\` — the only subcommand of \`${cmd}\` is \`${required}\``);
    }
  }
}

if (problems.length) {
  for (const p of problems) console.error(`  ${p}`);
  console.error(`\n  Dispatched: ${[...commands].sort().join(', ')}`);
  process.exit(1);
}
console.log(`module-commands-exist: ${spans} command span(s) across modules/ all resolve (${commands.size} dispatched)`);
