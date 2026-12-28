import { readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Manifest } from './types.ts';
import { ejectedRungsVersion } from './ejected.ts';

export type Params = Record<string, Record<string, unknown>>;

/**
 * `{{param}}` substitution, in file contents and in path segments. No
 * conditionals, no loops — ADR-0003. A module that needs a conditional is two
 * modules, or reaches file content through a managed block.
 *
 * `${{ … }}` is never substituted: GitHub Actions expressions share the
 * delimiter, and without the passthrough the `ci` module corrupts its own
 * workflow file at install — a broken file rather than an error.
 */
export function substitute(text: string, module: string, params: Params): string {
  return text.replace(/(^|[^$])\{\{([a-z_.]+)\}\}/g, (whole, lead: string, ref: string) => {
    const [a, b] = ref.includes('.') ? ref.split('.') : [module, ref];
    const value = params[a]?.[b];
    if (value === undefined) return whole; // leave it visible rather than emitting an empty string
    return lead + format(value);
  });
}

function format(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map((x) => JSON.stringify(x)).join(', ')}]`;
  if (typeof v === 'boolean' || typeof v === 'number') return String(v);
  return String(v);
}

/**
 * Facts about the target repository, addressable from a default as `{{repo.<key>}}`.
 *
 * `repo` is a **reserved namespace, not a module**, which is what keeps it clear of
 * `modules/README.md` rule 9b — referencing a module you have not declared is an undeclared
 * coupling, but every module already sits in a repository, so there is nothing to declare.
 *
 * Deliberately one key. `git_remote` and `branch` were considered and left out: nothing consumes
 * them, and rule 9e is about the knob wired to nothing that stays invisible until someone compares
 * every module at once.
 */
function repoFacts(repoRoot?: string): Record<string, unknown> {
  return repoRoot ? { dirname: basename(resolve(repoRoot)) } : {};
}

/**
 * Facts about the Rungs artifact doing the rendering. Source execution and the
 * published bundle live in `src/` and `dist/` respectively, so the package
 * manifest is one directory above `import.meta.url` in both cases.
 *
 * This is deliberately not a module parameter. Parameters are copied into an
 * install record and retained on upgrade; a CLI version must instead advance
 * when the consumer explicitly invokes a newer artifact.
 */
function rungsFacts(): Record<string, unknown> {
  // After ejection there is no package manifest beside the bundle — the runner
  // sits in the consumer's `.rungs/` — so the version that produced the bundle
  // is read from the ejected metadata instead. Without this the read threw, the
  // caller's catch returned no table, and the meta-gate passed without running
  // a single fixture (WI-077).
  const ejected = ejectedRungsVersion();
  if (ejected) return { version: ejected };
  const packageJson = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'package.json');
  return { version: JSON.parse(readFileSync(packageJson, 'utf8')).version };
}

/** The version of the running artifact, from the same source templates use. */
export function rungsVersion(): string {
  return String(rungsFacts().version);
}

/**
 * Defaults from every manifest, with explicit overrides applied on top.
 *
 * `repoRoot` is optional only so a caller with no repository in hand can still read defaults. When
 * it is absent `{{repo.dirname}}` does not resolve, and `substitute` leaves the token visible
 * rather than emitting an empty string — the same bias as every other unresolved reference, and
 * the reason a missing root shows up as a wrong-looking file instead of a silently blank heading.
 */
export function resolveParams(mods: Manifest[], overrides: Params = {}, repoRoot?: string): Params {
  const out: Params = {};
  for (const m of mods) {
    out[m.name] = {};
    for (const [k, spec] of Object.entries(m.params)) out[m.name][k] = spec.default;
  }

  // **Overrides go on before cross-module references resolve.** They were
  // applied last, which meant a default referencing another module's parameter
  // had already baked in that module's *default* — so installing into hexguard
  // with `--set backlog.root=.ai/backlog` put the findings register at
  // `docs/.ai/backlog/FINDINGS.md` and left every link to it pointing at
  // `docs/backlog/FINDINGS.md`. The gate caught it on the first real install;
  // nothing in a scratch repo could have, because nothing there overrides.
  for (const [mod, vals] of Object.entries(overrides)) {
    out[mod] = { ...(out[mod] ?? {}), ...vals };
  }

  // Facts win over manifests and overrides: both namespaces describe the
  // execution context, not consumer configuration.
  out.repo = repoFacts(repoRoot);
  out.rungs = rungsFacts();

  // A default may reference another module's parameter, e.g. findings' register
  // living at `docs/{{backlog.root}}/FINDINGS.md`. One level only — a chain
  // would be a template language arriving through the back door.
  for (const m of mods) {
    for (const [k, v] of Object.entries(out[m.name])) {
      if (typeof v === 'string' && v.includes('{{')) out[m.name][k] = substitute(v, m.name, out);
    }
  }
  return out;
}

/** Comment syntax for a managed block, chosen by the target file. */
export function markers(targetPath: string, module: string, version: string) {
  const hash = /\.(toml|ya?ml|gitignore|gitattributes|sh|ps1|conf|properties)$|(^|\/)\.(gitignore|gitattributes)$/.test(
    targetPath,
  );
  return hash
    ? { begin: `# rungs:begin ${module}@${version}`, end: `# rungs:end ${module}` }
    : { begin: `<!-- rungs:begin ${module}@${version} -->`, end: `<!-- rungs:end ${module} -->` };
}

/**
 * Replace an existing managed block, or append one. Content outside every block
 * is the user's and is never touched — that is what makes the upgrade story
 * mechanical and divergence a decision rather than an error.
 */
export function mergeBlock(existing: string, fragment: string, module: string): string {
  // Marker whitespace belongs to the marker line. `\\s*` also consumes newlines,
  // which made the end match swallow inter-block separators and the file's final
  // newline whenever an unchanged gate block was registered again (F-040). The
  // match deliberately stops before CR/LF so those surrounding bytes stay outside
  // the managed block.
  const beginRe = new RegExp(
    `^[ \\t]*(?:<!--|#)[ \\t]*rungs:begin ${module}(?:@[\\w.\\-]+)?[ \\t]*(?:-->)?[ \\t]*$`,
    'm',
  );
  const endRe = new RegExp(
    `^[ \\t]*(?:<!--|#)[ \\t]*rungs:end ${module}[ \\t]*(?:-->)?[ \\t]*$`,
    'm',
  );
  const b = existing.match(beginRe);
  const e = existing.match(endRe);
  if (b && e && b.index !== undefined && e.index !== undefined && e.index > b.index) {
    const before = existing.slice(0, b.index);
    const after = existing.slice(e.index + e[0].length);
    const current = existing.slice(b.index, e.index + e[0].length);
    const normalise = (value: string) => value.replace(/\r\n|\r|\n/g, '\n');
    const replacement = fragment.trim();

    // Registration builds fragments with LF on every platform. If the managed
    // content is otherwise identical, preserve the original bytes—including a
    // consumer checkout's CRLF convention—rather than manufacturing a diff.
    if (normalise(current) === normalise(replacement)) return existing;

    const newline = current.match(/\r\n|\r|\n/)?.[0] ?? existing.match(/\r\n|\r|\n/)?.[0] ?? '\n';
    return `${before}${normalise(replacement).replace(/\n/g, newline)}${after}`;
  }
  const sep = existing.endsWith('\n\n') ? '' : existing.endsWith('\n') ? '\n' : '\n\n';
  return `${existing}${sep}${fragment.trim()}\n`;
}
