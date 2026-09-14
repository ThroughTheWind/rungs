import { basename, posix } from 'node:path';
import type { Manifest } from '../types.ts';
import type { Params } from '../substitute.ts';
import { errorText, frontmatter, sourceLinks, sourceText, type Issue, type SourceLink } from './read.ts';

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
