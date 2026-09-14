import { basename, posix } from 'node:path';
import type { Manifest } from '../types.ts';
import type { Params } from '../substitute.ts';
import { readRules, renderRule, type Harness } from '../render.ts';
import { CLAUDE_SETTINGS, HOOK_EVENTS, hookCommandFor, hookRenderEntries } from '../hooks.ts';
import { HOOK_EVALUATORS } from '../hook-engine.ts';
import { semanticText } from '../text.ts';
import { errorText, frontmatter, readSection, sourceLinks, sourceText, type Issue, type Section, type SourceLink } from './read.ts';

/**
 * Repository-local agent setup, read as evidence. Everything here says what is **present in this
 * repository**; nothing here observes what the operator's running agent actually loaded, and the
 * client is required to say so.
 */

/** The Agent Skills specification's frontmatter fields; anything else is a harness extension. */
export const SKILL_SPEC_FIELDS = Object.freeze(['name', 'description', 'license', 'compatibility', 'metadata', 'allowed-tools']);
export const SKILL_DIRECTORIES = Object.freeze(['.claude/skills', '.agents/skills']);

export type Ownership = 'managed' | 'kept' | 'local' | 'unknown';

export interface SkillRecord {
  name: string;
  path: string;
  directory: string;
  /** Under the configured skills directory, as opposed to another standard location. */
  configured: boolean;
  state: 'ok' | 'unsupported' | 'error' | 'absent';
  issues: string[];
  description: string;
  /** Declared frontmatter, verbatim by key; the client presents spec and extension fields apart. */
  fields: Record<string, string | string[]>;
  extensionFields: string[];
  ownership: Ownership;
  /** Module whose emission covers this path, when the install record explains it. */
  module: string | null;
  /** Detection state of the file for a managed skill: current, stale, diverged, missing or kept. */
  fileState: string | null;
  links: SourceLink[];
  /** Other regular files inside the skill directory, bounded. */
  supporting: string[];
  supportingTruncated: boolean;
  /** Peer skill names literally present in the description, as the neighbours gate reads them. */
  neighbours: string[];
  body: string;
  bytes: number;
}

const SUPPORTING_LIMIT = 20;
const asString = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback);

/** Which directory the install record makes canonical; the detector applies the same rule. */
export function configuredSkillsDirectory(params: Params, harnesses: string[] | undefined): string {
  const declared = asString(params.skills?.dir);
  if (declared) return declared.replace(/\/+$/, '');
  return harnesses !== undefined && !harnesses.includes('claude') ? '.agents/skills' : '.claude/skills';
}

interface OwnershipIndex {
  /** path → { module, fileState } for every file an installed module emits. */
  byPath: Map<string, { module: string; fileState: string }>;
  /** True when at least one module's ownership could not be computed. */
  incomplete: boolean;
  recordUsable: boolean;
}

/** Ownership comes from the existing detection evidence, never from a second hash of the file. */
export function ownershipIndex(modules: { name: string; installed?: unknown; detection: any }[], recordUsable: boolean): OwnershipIndex {
  const byPath = new Map<string, { module: string; fileState: string }>();
  let incomplete = !recordUsable;
  for (const mod of modules) {
    if (!mod.installed) continue;
    const ours = mod.detection?.ours;
    if (!ours) {
      incomplete = true;
      continue;
    }
    for (const fileState of ['current', 'stale', 'diverged', 'missing', 'kept'])
      for (const path of ours[fileState] ?? []) byPath.set(path, { module: mod.name, fileState });
  }
  return { byPath, incomplete, recordUsable };
}

export function ownershipOf(path: string, index: OwnershipIndex): { ownership: Ownership; module: string | null; fileState: string | null } {
  const owned = index.byPath.get(path);
  if (owned) return { ownership: owned.fileState === 'kept' ? 'kept' : 'managed', module: owned.module, fileState: owned.fileState };
  return { ownership: index.incomplete ? 'unknown' : 'local', module: null, fileState: null };
}

export function inspectSkills(
  root: string,
  files: string[],
  params: Params,
  harnesses: string[] | undefined,
  index: OwnershipIndex,
  mods: Manifest[],
) {
  const configured = configuredSkillsDirectory(params, harnesses);
  // The installer emits skills by harness rule; the `skills.dir` parameter is where the skill
  // gates scan. Both are facts of this repository, and they can disagree.
  const emission = configuredSkillsDirectory({}, harnesses);
  const directories = [...new Set([configured, emission, ...SKILL_DIRECTORIES])];
  const issues: Issue[] = [];
  if (configured !== emission)
    issues.push({
      path: '.ai/rungs.toml',
      message: `The recorded skills directory '${configured}' differs from '${emission}', where the recorded harness set emits module skills.`,
    });
  const skills: SkillRecord[] = [];
  const present = new Set(files);
  const paths = new Set<string>();
  for (const dir of directories) {
    for (const file of files) if (file.startsWith(`${dir}/`) && basename(file) === 'SKILL.md') paths.add(file);
  }
  // A managed skill the record expects and the tree lacks is evidence too: declared, absent.
  for (const [path, owned] of index.byPath)
    if (owned.fileState === 'missing' && basename(path) === 'SKILL.md' && directories.some((dir) => path.startsWith(`${dir}/`)))
      paths.add(path);
  for (const path of [...paths].sort()) {
    const directory = posix.dirname(path);
    const dir = directories.find((d) => path.startsWith(`${d}/`)) ?? configured;
    const owned = ownershipOf(path, index);
    const skill: SkillRecord = {
      name: basename(directory),
      path,
      directory,
      configured: dir === configured,
      state: 'ok',
      issues: [],
      description: '',
      fields: {},
      extensionFields: [],
      ownership: owned.ownership,
      module: owned.module,
      fileState: owned.fileState,
      links: [],
      supporting: [],
      supportingTruncated: false,
      neighbours: [],
      body: '',
      bytes: 0,
    };
    try {
      if (!present.has(path)) {
        skill.state = 'absent';
        skill.issues.push('Declared by the install record and absent from the tree.');
      } else {
        const source = sourceText(root, path);
        if (source.state !== 'ok') throw new Error('Skill is absent, changed or exceeds the source limit.');
        skill.bytes = source.bytes;
        const parsed = frontmatter(source.text, { blockScalars: true });
        skill.fields = parsed.fields;
        skill.issues.push(...parsed.issues);
        skill.description = asString(parsed.fields.description);
        skill.body = parsed.body;
        skill.links = sourceLinks(root, path, source.text);
        const declared = asString(parsed.fields.name);
        if (!declared) skill.issues.push('No declared name; the directory name is shown.');
        else if (declared !== skill.name) skill.issues.push(`Declared name '${declared}' differs from directory '${skill.name}'.`);
        if (!skill.description) skill.issues.push('No declared description; the routing surface is empty.');
        skill.extensionFields = Object.keys(parsed.fields).filter((key) => !SKILL_SPEC_FIELDS.includes(key));
        if (skill.issues.length) skill.state = 'unsupported';
        const siblings = files.filter((f) => f.startsWith(`${directory}/`) && f !== path).sort();
        skill.supporting = siblings.slice(0, SUPPORTING_LIMIT);
        skill.supportingTruncated = siblings.length > SUPPORTING_LIMIT;
      }
    } catch (error) {
      skill.state = 'error';
      skill.issues.push(errorText(error));
    }
    skills.push(skill);
  }
  const names = new Set(skills.map((s) => s.name));
  for (const skill of skills)
    skill.neighbours = [...names].filter((name) => name !== skill.name && skill.description.includes(name)).sort();
  // Which bundled modules declare an extension opt-in for a skill of this name — a manifest fact.
  const optIns = new Map<string, string[]>();
  for (const mod of mods)
    for (const [name, spec] of Object.entries(mod.skills ?? {}))
      if (spec?.extensions) optIns.set(name, [...(optIns.get(name) ?? []), mod.name]);
  return {
    state: issues.length ? 'partial' : skills.length ? 'ok' : 'absent',
    configuredDirectory: configured,
    emissionDirectory: emission,
    directories,
    ownershipComplete: !index.incomplete,
    skills: skills.map((skill) => ({ ...skill, extensionOptIns: optIns.get(skill.name) ?? [] })),
    issues,
    scope: `SKILL.md files under ${directories.join(' and ')}. Presence in the repository does not show that a running agent loaded them.`,
  };
}
export const INSTRUCTION_DOCUMENTS = Object.freeze(['AGENTS.md', 'CLAUDE.md', '.github/copilot-instructions.md']);
export const HARNESS_NAMES: readonly string[] = Object.freeze(['claude', 'copilot', 'cursor', 'agents-md']);

export function inspectInstructions(root: string, files: string[], index: OwnershipIndex) {
  const present = new Set(files);
  const documents = INSTRUCTION_DOCUMENTS.map((path) => {
    const owned = ownershipOf(path, index);
    const doc = {
      path,
      state: 'absent' as 'ok' | 'absent' | 'partial' | 'error',
      issues: [] as string[],
      lines: 0,
      bytes: 0,
      blocks: [] as string[],
      /** `CLAUDE.md` bridging to `AGENTS.md` through the include line the instructions module emits. */
      includesAgents: null as boolean | null,
      links: [] as SourceLink[],
      ownership: owned.ownership,
      module: owned.module,
      fileState: owned.fileState,
    };
    if (!present.has(path)) return doc;
    try {
      const source = sourceText(root, path);
      if (source.state === 'absent') return doc;
      const text = semanticText(source.text);
      doc.state = source.state === 'ok' ? 'ok' : 'partial';
      if (source.state !== 'ok') doc.issues.push('Source changed during the read or exceeds the read limit; counts describe the read portion.');
      doc.bytes = source.bytes;
      doc.lines = text.split('\n').length;
      doc.blocks = [...text.matchAll(/<!--\s*rungs:begin\s+(\S+)\s*-->/g)].map((m) => m[1]);
      const ends = new Set([...text.matchAll(/<!--\s*rungs:end\s+(\S+)\s*-->/g)].map((m) => m[1].replace(/@.*$/, '')));
      for (const block of doc.blocks) if (!ends.has(block.replace(/@.*$/, ''))) doc.issues.push(`Managed block '${block}' has no matching end marker.`);
      if (path === 'CLAUDE.md') doc.includesAgents = /^@AGENTS\.md\s*$/m.test(text);
      doc.links = sourceLinks(root, path, source.text);
    } catch (error) {
      doc.state = 'error';
      doc.issues.push(errorText(error));
    }
    return doc;
  });
  const any = documents.some((doc) => doc.state !== 'absent');
  return {
    state: any ? (documents.some((doc) => doc.state === 'error' || doc.state === 'partial') ? 'partial' : 'ok') : 'absent',
    documents,
    present: documents.filter((doc) => doc.state !== 'absent').map((doc) => doc.path),
    issues: [] as Issue[],
    scope: 'The canonical entry documents at the repository root. Which one a harness reads first, and whether it reads the others, is not inferred.',
  };
}

export function inspectRules(root: string, files: string[], harnesses: string[] | undefined, index: OwnershipIndex) {
  const issues: Issue[] = [];
  const present = new Set(files);
  // The same population `readRules` walks: every Markdown file under the directory except the scaffold README.
  const listed = files.filter((f) => f.startsWith('.ai/rules/') && f.endsWith('.md') && f !== '.ai/rules/README.md').sort();
  let parsed: ReturnType<typeof readRules> = [];
  try {
    parsed = readRules(root);
  } catch (error) {
    issues.push({ path: '.ai/rules', message: errorText(error) });
  }
  const known = harnesses?.filter((h): h is Harness => HARNESS_NAMES.includes(h)) ?? [];
  const unknownHarnesses = harnesses?.filter((h) => !HARNESS_NAMES.includes(h)) ?? [];
  const rules = listed.map((path) => {
    const file = path.slice('.ai/rules/'.length);
    const rule = parsed.find((r) => r.file === file);
    const owned = ownershipOf(path, index);
    const record = {
      path,
      file,
      state: rule ? ('ok' as const) : ('unsupported' as const),
      issues: rule ? [] : ['No supported frontmatter block; `rungs render` does not emit this file.'],
      description: rule?.description ?? '',
      paths: rule?.paths ?? [],
      enforcement: rule?.enforcement ?? null,
      ownership: owned.ownership,
      module: owned.module,
      fileState: owned.fileState,
      renderings: [] as {
        harness: string;
        target: string | null;
        state: 'current' | 'stale' | 'absent' | 'degraded' | 'error';
        dropped: string[];
        note: string | null;
      }[],
    };
    if (rule && !rule.paths.length) record.issues.push('No `paths`; the rule has no scope to load under.');
    if (rule && !rule.enforcement) record.issues.push('No `enforcement` declared (gated | review-only).');
    else if (rule && !['gated', 'review-only'].includes(rule.enforcement!)) record.issues.push(`Enforcement '${rule.enforcement}' is not gated or review-only.`);
    if (rule)
      for (const harness of known) {
        try {
          const out = renderRule(rule, harness);
          if ('degraded' in out) {
            record.renderings.push({ harness, target: null, state: 'degraded', dropped: [], note: out.degraded });
            continue;
          }
          let state: 'current' | 'stale' | 'absent' = 'absent';
          if (present.has(out.target)) {
            const onDisk = sourceText(root, out.target);
            state = onDisk.state === 'ok' && semanticText(onDisk.text) === semanticText(out.content) ? 'current' : 'stale';
          }
          record.renderings.push({ harness, target: out.target, state, dropped: out.dropped, note: null });
        } catch (error) {
          record.renderings.push({ harness, target: null, state: 'error', dropped: [], note: errorText(error) });
        }
      }
    return record;
  });
  if (harnesses === undefined) issues.push({ path: '.ai/rungs.toml', message: 'No recorded harness set; rendered destinations are not computed.' });
  for (const harness of unknownHarnesses) issues.push({ path: '.ai/rungs.toml', message: `Recorded harness '${harness}' is not one the renderer knows.` });
  return {
    state: issues.length ? 'partial' : rules.length ? 'ok' : 'absent',
    harnesses: known,
    rules,
    issues,
    scope: 'Rule sources under .ai/rules and the destinations the recorded harness set renders them to. A current rendering is present in the tree; whether a harness loads it is not observed.',
  };
}

interface HookEntry {
  file: string;
  event: string;
  matcher: string | null;
  type: string;
  command: string;
  ownership: Ownership;
  gate: string | null;
  /** Repository files the command names, as evidence; not a claim about what it executes. */
  files: string[];
}

function commandFiles(command: string, present: Set<string>): string[] {
  const found = new Set<string>();
  for (const token of command.split(/\s+/)) {
    const bare = token.replace(/^['"]|['"]$/g, '').replace(/^\.\//, '').replaceAll('\\', '/');
    if (bare && present.has(bare)) found.add(bare);
  }
  return [...found];
}

export function inspectHooks(root: string, files: string[], harnesses: string[] | undefined, registry: Section<any>) {
  const issues: Issue[] = [];
  const present = new Set(files);
  const declared = ((registry.value?.gates ?? []) as any[])
    .filter((gate) => gate.trigger)
    .map((gate) => ({
      id: gate.id,
      module: gate.module ?? null,
      trigger: gate.trigger,
      event: HOOK_EVENTS[gate.trigger] ?? null,
      matcher: gate.matcher ?? null,
      engine: gate.engine ?? null,
      hookEngine: !!(gate.engine && HOOK_EVALUATORS[gate.engine]),
      table: gate.table ?? null,
      why: gate.why ?? null,
      command: hookCommandFor(gate.id),
      launcher: present.has('.ai/rungs.mjs'),
      emission: [] as { harness: string; target: string | null; degraded: string | null }[],
    }));
  if (registry.state !== 'ok' && registry.state !== 'absent') issues.push({ path: registry.source ?? '.ai/gates.toml', message: 'The registry could not be read; declared hooks are unknown.' });
  const known = harnesses?.filter((h): h is Harness => HARNESS_NAMES.includes(h)) ?? [];
  if (declared.length && known.length)
    try {
      for (const entry of hookRenderEntries(root, known)) {
        const hook = declared.find((d) => `hook ${d.id}` === entry.rule);
        hook?.emission.push({ harness: entry.harness, target: entry.target ?? null, degraded: entry.degraded ?? null });
      }
    } catch (error) {
      issues.push({ path: '.ai/gates.toml', message: errorText(error) });
    }
  const commands = new Map(declared.map((d) => [d.command, d.id]));
  const settings = [CLAUDE_SETTINGS, '.claude/settings.local.json'].map((path) => {
    const read = readSection(root, path, (text) => {
      const value = JSON.parse(text);
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Settings must hold a JSON object.');
      const hooks = value.hooks;
      if (hooks !== undefined && (!hooks || typeof hooks !== 'object' || Array.isArray(hooks))) throw new Error('`hooks` must be an object keyed by event.');
      const entries: HookEntry[] = [];
      const problems: string[] = [];
      for (const [event, list] of Object.entries(hooks ?? {})) {
        if (!Array.isArray(list)) {
          problems.push(`Event '${event}' is not an array of entries.`);
          continue;
        }
        list.forEach((group: any, at: number) => {
          if (!group || typeof group !== 'object' || !Array.isArray(group.hooks)) {
            problems.push(`Event '${event}' entry ${at + 1} has no hooks array.`);
            return;
          }
          for (const hook of group.hooks) {
            if (!hook || typeof hook !== 'object' || typeof hook.command !== 'string') {
              problems.push(`Event '${event}' entry ${at + 1} has a hook without a command string.`);
              continue;
            }
            const gate = commands.get(hook.command) ?? null;
            entries.push({
              file: path,
              event,
              matcher: typeof group.matcher === 'string' ? group.matcher : null,
              type: typeof hook.type === 'string' ? hook.type : 'unknown',
              command: hook.command,
              ownership: gate ? 'managed' : 'local',
              gate,
              files: commandFiles(hook.command, present),
            });
          }
        });
      }
      return { entries, problems, otherKeys: Object.keys(value).filter((k) => k !== 'hooks') };
    });
    if (read.value?.problems.length) {
      read.state = 'partial';
      read.issues.push(...read.value.problems.map((message) => ({ path, message })));
    }
    return { path, ...read };
  });
  const entries = settings.flatMap((s) => s.value?.entries ?? []);
  return {
    state:
      issues.length || settings.some((s) => s.state === 'error' || s.state === 'partial')
        ? 'partial'
        : declared.length || entries.length
          ? 'ok'
          : 'absent',
    harness: 'claude',
    declared,
    settings: settings.map(({ value, ...rest }) => ({ ...rest, entries: value?.entries ?? [], otherKeys: value?.otherKeys ?? [] })),
    issues,
    scope: 'Hook gates declared in the registry and every command hook in the Claude Code settings files. Whether a running harness loads these settings is not observed; other harnesses have no hook mechanism the renderer knows.',
  };
}
