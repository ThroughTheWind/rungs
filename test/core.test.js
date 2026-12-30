import assert from './assert.js';
import test from 'node:test';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { execFileSync, execSync, spawnSync } from 'node:child_process';
import { hostname, tmpdir } from 'node:os';
import { basename, delimiter, dirname, join, resolve } from 'node:path';
import { land, parseGitRefFormatOutput, sessionStart, worktrees } from '../src/concurrency.ts';

import { loadAllModules, auditModules, loadManifest } from '../src/manifest.ts';
import { addModule, blockedByConflict, blockedByParadigm, contentHash, emittedFiles, ownershipHash } from '../src/add.ts';
import { applyArchive, planArchive } from '../src/backlog.ts';
import { changeRequiresFile, computedClaim, gitStatusReconcile, parseGitPathList, registerSchema, selfDeclaredClosure } from '../src/engines2.ts';
import { boardReconcile, changelogFreshness } from '../src/engines3.ts';
import { applyUpgrade, eject, EjectRefusal, planUpgrade, readRecord, updateRecordAfterUpgrade } from '../src/lifecycle.ts';
import { ENGINES, frontmatterSchema, linkIntegrity } from '../src/engines.ts';
import { markers, mergeBlock, resolveParams, substitute } from '../src/substitute.ts';
import { collapseDuplicates, explainWith } from '../src/explain.ts';
import { runSelfTests } from '../src/selftest.ts';
import { loadTable, runGates, UnknownTierError } from '../src/check.ts';
import { hookRenderEntries, HookRefusal, hookVerdict, preflightHooks, registerHooks } from '../src/hooks.ts';
import { evaluateShellSafety } from '../src/hook-engine.ts';
import { renderDerivedBlocks } from '../src/render.ts';
import { semanticText } from '../src/text.ts';
import { parse as parseToml } from 'smol-toml';
import { ENGINE_TABLE_KEYS, selectEngineTable } from '../src/engine-table.ts';
import { readVersionSource } from '../src/version-source.ts';
import { readRules } from '../src/render.ts';
import { COMMANDS } from '../src/help.ts';

test('substitute resolves local and cross-module values without touching passthrough expressions', () => {
  const params = {
    workflows: { path: 'docs/workflows' },
    repo: { dirname: 'demo' },
  };

  assert.equal(
    substitute('See {{path}} and {{repo.dirname}}; keep ${{github.sha}}.', 'workflows', params),
    'See docs/workflows and demo; keep ${{github.sha}}.',
  );
});

test('resolveParams applies overrides before cross-module defaults', () => {
  const modules = [
    {
      name: 'backlog',
      params: { root: { default: 'backlog' } },
    },
    {
      name: 'findings',
      params: { path: { default: 'docs/{{backlog.root}}/FINDINGS.md' } },
    },
  ];

  const resolved = resolveParams(modules, { backlog: { root: '.ai/backlog' } });
  assert.equal(resolved.findings.path, 'docs/.ai/backlog/FINDINGS.md');
});

test('resolveParams exposes the executing package version as a reserved render fact', () => {
  const expected = JSON.parse(readFileSync(resolve('package.json'), 'utf8')).version;
  const resolved = resolveParams([], { rungs: { version: '9.9.9' } }, '.');

  assert.equal(resolved.rungs.version, expected);
  assert.equal(
    substitute('use @rungs/cli@{{rungs.version}} and keep ${{ github.sha }}', 'instructions', resolved),
    `use @rungs/cli@${expected} and keep \${{ github.sha }}`,
  );
});

test('the generated launcher upgrades when managed and remains protected when diverged', () => {
  const root = mkdtempSync(join(tmpdir(), 'rungs-launcher-upgrade-'));
  const instructions = loadManifest(resolve('modules', 'instructions'));
  const rel = '.ai/rungs.mjs';
  const old = "const packageSpec = '@rungs/cli@0.0.0';\n";

  try {
    mkdirSync(join(root, '.ai'), { recursive: true });
    writeFileSync(join(root, rel), old);
    writeFileSync(
      join(root, '.ai', 'rungs.toml'),
      [
        '[repo]',
        'harnesses = ["agents-md"]',
        '',
        '[modules.instructions]',
        'version = "1.1.0"',
        'state = "managed"',
        '',
        '[modules.instructions.hashes]',
        `"${rel}" = "${contentHash(old)}"`,
        '',
      ].join('\n'),
    );

    const record = readRecord(root);
    assert.ok(record);
    const planned = planUpgrade(root, [instructions], record);
    const launcher = planned[0].files.find((file) => file.rel === rel);
    assert.equal(launcher?.state, 'stale', 'an unchanged old launcher is ours to advance');

    applyUpgrade(root, [instructions], record, [
      { ...planned[0], files: planned[0].files.filter((file) => file.rel === rel) },
    ]);
    const updatedRecord = readRecord(root);
    assert.ok(updatedRecord);
    const current = planUpgrade(root, [instructions], updatedRecord)[0].files.find((file) => file.rel === rel);
    assert.equal(current?.state, 'current', 'the rewritten launcher and recorded hash agree');

    const edited = `${readFileSync(join(root, rel), 'utf8')}\n// consumer edit\n`;
    writeFileSync(join(root, rel), edited);
    const divergedPlan = planUpgrade(root, [instructions], updatedRecord);
    const diverged = divergedPlan[0].files.find((file) => file.rel === rel);
    assert.equal(diverged?.state, 'diverged');
    applyUpgrade(root, [instructions], updatedRecord, divergedPlan);
    assert.equal(readFileSync(join(root, rel), 'utf8'), edited, 'upgrade never overwrites a diverged launcher');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('mergeBlock replaces only the managed block and preserves surrounding text', () => {
  const existing = ['before', '<!-- rungs:begin demo@1.0.0 -->', 'old', '<!-- rungs:end demo -->', 'after', ''].join('\n');
  const updated = mergeBlock(existing, '<!-- rungs:begin demo@1.1.0 -->\nnew\n<!-- rungs:end demo -->', 'demo');

  assert.match(updated, /^before\n<!-- rungs:begin demo@1\.1\.0 -->\nnew/m);
  assert.match(updated, /<!-- rungs:end demo -->\nafter\n$/);
  assert.equal(updated.includes('old'), false);
});

test('mergeBlock preserves gate-block separators and the terminal newline', () => {
  const first = '# rungs:begin first@1.0.0\nfirst body\n# rungs:end first';
  const second = '# rungs:begin second@1.0.0\nsecond body\n# rungs:end second';
  const registry = ['[runner]', '', first, '', second, ''].join('\n');

  assert.equal(mergeBlock(registry, first, 'first'), registry, 'an unchanged middle block is byte-stable');
  assert.equal(mergeBlock(registry, second, 'second'), registry, 'an unchanged final block keeps the final newline');

  const replacement = '# rungs:begin first@1.1.0\nnew first body\n# rungs:end first';
  const expected = ['[runner]', '', replacement, '', second, ''].join('\n');
  assert.equal(
    mergeBlock(registry, replacement, 'first'),
    expected,
    'a real replacement changes only the selected managed block',
  );

  const crlfRegistry = registry.replace(/\n/g, '\r\n');
  const crlfExpected = expected.replace(/\n/g, '\r\n');
  assert.equal(
    mergeBlock(crlfRegistry, first, 'first'),
    crlfRegistry,
    'an LF fragment identical to a CRLF middle block preserves every original byte',
  );
  assert.equal(
    mergeBlock(crlfRegistry, second.replace(/\n/g, '\r\n'), 'second'),
    crlfRegistry,
    'an unchanged CRLF final block preserves its terminal CRLF',
  );
  assert.equal(
    mergeBlock(crlfRegistry, replacement, 'first'),
    crlfExpected,
    'a real replacement adopts the managed block CRLF convention',
  );
});

test('module manifests are complete and parameter-auditable', () => {
  const modules = loadAllModules(resolve('modules'));
  assert.equal(modules.length, 15);
  assert.deepEqual(auditModules(modules), []);
});

test('managed marker syntax matches markdown and TOML files', () => {
  assert.deepEqual(markers('AGENTS.md', 'session', '1.1.0'), {
    begin: '<!-- rungs:begin session@1.1.0 -->',
    end: '<!-- rungs:end session -->',
  });
  assert.deepEqual(markers('.ai/gates.toml', 'gates', '1.0.0'), {
    begin: '# rungs:begin gates@1.0.0',
    end: '# rungs:end gates',
  });
});

test('self-declared closure catches an open finding declaring itself fixed, but honours a reasoned exception', () => {
  const root = mkdtempSync(join(tmpdir(), 'rungs-closure-'));
  const table = {
    file: 'FINDINGS.md',
    open_heading: 'Open findings',
    closed_heading: 'Closed findings',
    detail_heading: 'Detail',
    id_pattern: 'F-\\d{1,4}',
    open_row_pattern: '^\\|\\s*\\[?(F-\\d{1,4})\\]',
    detail_heading_pattern: '^###\\s+(F-\\d{1,4})\\s+—\\s+',
    declares_fixed: ['\\*\\*Fixed[.,)*]'],
    exempt_marker: 'closure-ok:',
  };
  const header = ['## Open findings', '', '| [F-001] |', '', '## Closed findings', '', '## Detail', ''].join('\n');

  writeFileSync(join(root, 'FINDINGS.md'), `${header}### F-001 — stale observation\n\n**Fixed.**\n`);
  assert.equal(selfDeclaredClosure(table, root, ['FINDINGS.md']).findings.length, 1);

  writeFileSync(join(root, 'FINDINGS.md'), `${header}### F-001 — stale observation\n\n<!-- closure-ok: only the mitigation shipped -->\n**Fixed.**\n`);
  assert.deepEqual(selfDeclaredClosure(table, root, ['FINDINGS.md']).findings, []);

  writeFileSync(join(root, 'FINDINGS.md'), `${header}### F-001 — stale observation\n\nThis is a citation: F-002 is **Fixed.**\n`);
  assert.deepEqual(selfDeclaredClosure(table, root, ['FINDINGS.md']).findings, []);
});

test('register schema ignores an explicit no-record row but still validates a real open finding', () => {
  const root = mkdtempSync(join(tmpdir(), 'rungs-register-empty-'));
  const table = {
    file: 'FINDINGS.md',
    table: 'Closed',
    required_cols: ['Id', 'What', 'Disposition', 'Reason'],
    non_empty: ['Reason'],
    open: {
      table: 'Open',
      non_empty: ['Sev', 'Pri', 'What', 'Evidence'],
      enum: { Sev: ['high', 'medium', 'low'], Pri: ['now', 'next', 'someday'] },
    },
  };
  const document = (openRow) =>
    [
      '## Open',
      '',
      '| Id | Sev | Pri | What | Evidence | When to act | How to fix |',
      '| --- | --- | --- | --- | --- | --- | --- |',
      openRow,
      '',
      '## Closed',
      '',
      '| Id | What | Disposition | Reason |',
      '| --- | --- | --- | --- |',
      '| — | | | *nothing closed* |',
      '',
    ].join('\n');

  try {
    writeFileSync(join(root, 'FINDINGS.md'), document('| — | | | *nothing open* | | | |'));
    const empty = registerSchema(table, root, ['FINDINGS.md']);
    assert.deepEqual(empty.findings, []);
    assert.equal(empty.examined, 0, 'a no-record row is not evidence that a finding was checked');

    writeFileSync(join(root, 'FINDINGS.md'), document('| F-001 | | | real observation | | later | investigate |'));
    const malformed = registerSchema(table, root, ['FINDINGS.md']);
    assert.deepEqual(
      malformed.findings.map((finding) => finding.message),
      ["row F-001: 'Sev' is empty", "row F-001: 'Pri' is empty", "row F-001: 'Evidence' is empty"],
    );
    assert.equal(malformed.examined, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

/**
 * WI-038. The detector pass runs rungs' own engines over repos that never
 * adopted rungs, so its whole risk is confident noise: a finding that is true
 * about our conventions and meaningless about their repo.
 *
 * Measured on the source repos 2026-08-16 before this restriction existed:
 * `adr-index-current` reported a missing `adr-index` block on hexguard's
 * perfectly healthy decision index, and `specs-status-evidence` produced 70
 * findings on hexguard-templates whose spec register simply has its own
 * columns. Both are guaranteed by the repo's *state*, not its *content*.
 */
test('explain runs only repo-content gates over a repo that has its own equivalent', () => {
  const mods = [
    {
      name: 'adr',
      gates: [
        { id: 'adr-index-current', kind: 'declared', engine: 'render-freshness', applicability: 'our-artifacts', table: 'gates/adr.toml' },
        { id: 'adr-schema', kind: 'declared', engine: 'frontmatter-schema', applicability: 'our-schema', table: 'gates/adr.toml' },
        { id: 'adr-sections', kind: 'declared', engine: 'sections', applicability: 'repo-content', table: 'gates/adr.toml' },
        { id: 'adr-script', kind: 'command', command: 'rm -rf /' },
      ],
    },
  ];
  const theirs = [{ module: 'adr', state: 'theirs' }];

  const ran = [];
  const stub = (name) => () => (ran.push(name), { findings: [], examined: 1 });
  const engines = {
    'render-freshness': stub('render-freshness'),
    'frontmatter-schema': stub('frontmatter-schema'),
    sections: stub('sections'),
  };

  const result = explainWith(engines, mods, theirs, '/nowhere', []);

  assert.deepEqual(ran, ['sections'], 'only repo-content runs on a repo that is not ours');
  assert.equal(result.skipped.command, 1, 'a command gate is counted, never executed');
});

/**
 * WI-052. Applicability has **no default**. A gate that never said whether it
 * can read a foreign repo does not read one, and is named — silence resolving
 * to "safe" is precisely how WI-038's first version produced 71 findings that
 * were true about our conventions and meaningless about the repos they landed on.
 */
test('an undeclared gate does not run on a foreign repo and is reported by name', () => {
  const mods = [{ name: 'adr', gates: [{ id: 'adr-mystery', kind: 'declared', engine: 'link-integrity', table: 'gates/adr.toml' }] }];
  const ran = [];
  const engines = { 'link-integrity': () => (ran.push('ran'), { findings: [], examined: 1 }) };

  const foreign = explainWith(engines, mods, [{ module: 'adr', state: 'theirs' }], '/nowhere', []);
  assert.deepEqual(ran, [], 'an undeclared gate does not read somebody else\'s repo');
  assert.deepEqual(foreign.skipped.undeclared, ['adr-mystery'], 'and it is named, not silently dropped');

  // On a repo that *is* ours the question does not arise: the artifacts are ours
  // to read, so an undeclared gate still runs.
  const ours = explainWith(engines, mods, [{ module: 'adr', state: 'ours-current' }], '/nowhere', []);
  assert.deepEqual(ours.skipped.undeclared, [], 'applicability constrains foreign repos only');
});

/**
 * WI-045 / F-006. Self-test fixtures were declared and never executed, so every
 * one was documentation shaped like a test. The runner exists; this pins that it
 * actually distinguishes a passing fixture from a failing one, and that a shape
 * it cannot build is reported `unrun` rather than counted as a pass.
 */
test('the self-test runner executes a fixture and refuses to guess at one it cannot build', () => {
  const table = [{ id: 'demo', scan: ['probe.md'], required: ['id'] }];

  const ok = runSelfTests('demo', 'frontmatter-schema', table, [
    { expect: 'pass', fixture: { file: 'probe.md', frontmatter: { id: 'X' } } },
    { expect: 'fail', fixture: { file: 'probe.md', frontmatter: { title: 'no id here' } } },
  ]);
  assert.deepEqual(ok.map((r) => r.outcome), ['ok', 'ok'], 'both directions execute and agree');

  const wrong = runSelfTests('demo', 'frontmatter-schema', table, [
    { expect: 'fail', fixture: { file: 'probe.md', frontmatter: { id: 'X' } } },
  ]);
  assert.equal(wrong[0].outcome, 'mismatch', 'a fixture that disagrees with its engine is reported');

  // WI-087 gave every shipped shape a builder, so the examples here are a shape
  // no module declares and the one rule no engine implements. Both are `unrun`,
  // by name — never a pass.
  const unbuildable = runSelfTests('demo', 'frontmatter-schema', table, [
    { expect: 'pass', fixture: { no_such_shape: 1 } },
  ]);
  assert.equal(unbuildable[0].outcome, 'unrun', 'a shape with no builder is never a pass');
  assert.match(unbuildable[0].detail, /no builder/);

  // The `modified` shape belonged to the retired `design-mirror-not-edited` (F-062, WI-097); with
  // no named unsupported rule left it is an ordinary shape with no builder.
  const unsupported = runSelfTests('demo', 'render-freshness', table, [{ expect: 'pass', fixture: { modified: [] } }]);
  assert.equal(unsupported[0].outcome, 'unrun');
  assert.match(unsupported[0].detail, /no builder/, 'no rule is named unsupported any more');

  // A link fixture now states the context it needs and executes.
  const linkTable = { check: ['relative_markdown_links'], scan: ['**/*.md'] };
  const contextual = runSelfTests('demo', 'link-integrity', linkTable, [
    { expect: 'pass', input: 'See [x](./x.md).', fixture: { file: 'docs/a.md', exists: ['docs/x.md'] } },
    { expect: 'fail', input: 'See [x](./x.md).', fixture: { file: 'docs/a.md' } },
  ]);
  assert.deepEqual(contextual.map((r) => r.outcome), ['ok', 'ok'], 'declared context decides the verdict, not the expectation');

  // An engine that throws on its fixture is an error, not a coverage gap.
  const throwing = runSelfTests('demo', 'computed-claim', [{ id: 'v', sources: [{ file: 'package.json', path: 'version' }], rule: 'all-agree' }], [
    { expect: 'pass', fixture: { version_files: { 'package.json': '{' } } },
  ]);
  assert.notEqual(throwing[0].outcome, 'unrun', 'a fixture that reaches the engine is never reported as unrun');
});

/**
 * F-019. `[skills.<name>].extensions` was declared in manifests, documented in
 * `modules/README.md`, and implemented at **no** layer — not parsed, not
 * emitted, not read by the gate. `work-item` creates branches and merges, and
 * the manifest's reason for opting it out of model invocation had been inert
 * since it was written.
 *
 * Both directions matter: an opted-in key must be legal, and a key nobody opted
 * into must still fail — otherwise the fix is just a hole.
 */
test('a skill extension is legal only when its module opted in', () => {
  const root = mkdtempSync(join(tmpdir(), 'rungs-ext-'));
  const write = (rel, fm) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), `---\n${fm}\n---\n\nbody\n`);
    return rel;
  };
  const spec = {
    scan: ['.claude/skills/**/SKILL.md'],
    required: ['name', 'description'],
    allowed: ['name', 'description'],
    extensions_allowed_from: 'module.toml:skills.<name>.extensions',
  };

  const opted = write('.claude/skills/a/SKILL.md', 'name: a\ndescription: d\ndisable-model-invocation: true');
  const notOpted = write('.claude/skills/b/SKILL.md', 'name: b\ndescription: d\nargument-hint: x');

  const legal = frontmatterSchema({ ...spec, extensions_opted_in: ['disable-model-invocation'] }, root, [opted]);
  assert.deepEqual(legal.findings, [], 'an opted-in extension is not a non-spec key');

  const illegal = frontmatterSchema({ ...spec, extensions_opted_in: [] }, root, [notOpted]);
  assert.equal(illegal.findings.length, 1, 'a key nobody opted into still fails');
  assert.match(illegal.findings[0].message, /argument-hint/);

  // And with the rule absent entirely, nothing is legalised.
  const noRule = frontmatterSchema({ ...spec, extensions_allowed_from: undefined }, root, [opted]);
  assert.equal(noRule.findings.length, 1, 'without the rule, an extension is a non-spec key again');

  rmSync(root, { recursive: true, force: true });
});

test('the shipped work-item skill carries the extension its module opted into', () => {
  const modules = loadAllModules(resolve('modules'));
  const backlog = modules.find((m) => m.name === 'backlog');
  assert.ok(backlog.skills?.['work-item']?.extensions, 'the manifest declares the opt-in');

  const emitted = emittedFiles(backlog, resolveParams(modules, {}, '.'));
  const skill = emitted.get('.claude/skills/work-item/SKILL.md');
  // `\r?$`, because the assertion is about the *key being emitted*, not about
  // which line ending the checkout used. `.gitattributes` now normalises to LF
  // so this should not vary — but a test that fails on a CRLF checkout is
  // testing the checkout, and this one failed on windows-latest while passing
  // on a machine whose `core.autocrlf` happened to be false (F-034).
  assert.match(skill, /^disable-model-invocation: true\r?$/m, 'and it reaches the emitted skill');
  assert.doesNotMatch(
    emitted.get('.claude/skills/backlog-summary/SKILL.md'),
    /disable-model-invocation/,
    'a skill with no opt-in is untouched',
  );
});

test('every shipped gate declares its applicability', () => {
  const modules = loadAllModules(resolve('modules'));
  const undeclared = modules.flatMap((m) =>
    m.gates.filter((g) => g.kind === 'declared' && !g.applicability).map((g) => `${m.name}/${g.id}`),
  );
  assert.deepEqual(undeclared, [], 'the audit reports these too, but a test states the invariant');
});

test('explain collapses two gate ids reporting the identical finding set into one row', () => {
  const reported = collapseDuplicates([
    { module: 'gates', gate: 'gates-links-resolve', findings: [{ file: 'a.md', message: 'broken link → b.md' }], examined: 1 },
    { module: 'gates', gate: 'gates-paths-exist', findings: [{ file: 'a.md', message: 'broken link → b.md' }], examined: 1 },
    { module: 'gates', gate: 'gates-other', findings: [{ file: 'c.md', message: 'broken link → d.md' }], examined: 1 },
  ]);

  assert.equal(reported.length, 2, 'F-007: one check behind two ids is one finding, reported once');
  assert.equal(reported[0].gate, 'gates-links-resolve + gates-paths-exist', 'both ids stay visible');
});

/**
 * F-016. `upgrade --apply` rewrote a module's files and never its gates, so a
 * module version that added one left the registry on the old block and reported
 * success. Worse, the apply step only ran when a file was *stale* — and a
 * version that only adds a gate has none, so nothing happened at all.
 *
 * Unit-level here; the end-to-end reproduction against a scratch consumer is in
 * the item. This pins the two properties that matter: registration happens for
 * every module in the plan, not only ones with stale files, and it goes through
 * the same whole-block merge that makes removal work.
 */
/**
 * F-017. `upgrade` left the record naming the old version, so a repo on 1.2.0
 * described itself as 1.1.0 forever. The obvious fix — `writeInstallRecord` —
 * is worse than the bug: it hashes every emitted file that exists, which would
 * stamp our hash onto a **diverged** file, silently reclassify it as current,
 * and let the next upgrade overwrite an edit rungs promises never to touch.
 *
 * So the assertion that matters is the last one.
 */
test('the record update touches only the version and the files this run rewrote', () => {
  const root = mkdtempSync(join(tmpdir(), 'rungs-rec-'));
  mkdirSync(join(root, '.ai'), { recursive: true });
  writeFileSync(
    join(root, '.ai', 'rungs.toml'),
    [
      '# Installed by `rungs`. Header comment that must survive.',
      '',
      '[modules.session]',
      'version = "1.1.0"',
      'state   = "managed"',
      '',
      '[modules.session.hashes]',
      '".ai/session.md" = "MINE-diverged"',
      '".ai/archive/README.md" = "old-hash"',
      '',
      '[modules.other]',
      'version = "9.9.9"',
      '',
    ].join('\n'),
  );

  const changed = updateRecordAfterUpgrade(root, [
    { module: 'session', version: '1.2.0', hashes: new Map([['.ai/archive/README.md', 'new-hash']]) },
  ]);
  const text = readFileSync(join(root, '.ai', 'rungs.toml'), 'utf8');

  assert.equal(changed, 2, 'one version line and one hash');
  assert.match(text, /\[modules\.session\]\nversion = "1\.2\.0"/, 'the version moved');
  assert.match(text, /"\.ai\/archive\/README\.md" = "new-hash"/, 'the rewritten file has its new hash');
  assert.match(text, /"\.ai\/session\.md" = "MINE-diverged"/, 'a diverged file keeps its hash, so it stays diverged');
  assert.match(text, /\[modules\.other\]\nversion = "9\.9\.9"/, 'an untouched module is untouched');
  assert.match(text, /^# Installed by `rungs`/, 'the header comment survives');

  rmSync(root, { recursive: true, force: true });
});

test('record updates preserve CRLF, terminal-newline state and skip a byte-identical write', () => {
  for (const terminal of [false, true]) {
    const root = mkdtempSync(join(tmpdir(), 'rungs-rec-crlf-'));
    const path = join(root, '.ai', 'rungs.toml');
    mkdirSync(dirname(path), { recursive: true });
    const lines = [
      '# consumer record',
      '[modules.session]',
      'version = "1.1.0"',
      '[modules.session.hashes]',
      '".ai/session.md" = "old-hash"',
    ];
    writeFileSync(path, lines.join('\r\n') + (terminal ? '\r\n' : ''));

    const update = [{
      module: 'session',
      version: '1.2.0',
      hashes: new Map([['.ai/session.md', 'new-hash']]),
    }];
    assert.equal(updateRecordAfterUpgrade(root, update), 2);
    const updated = readFileSync(path, 'utf8');
    assert.doesNotMatch(updated, /(?<!\r)\n/, 'a replacement must not introduce bare LF');
    assert.equal(updated.endsWith('\r\n'), terminal, 'terminal-newline presence is preserved');

    const oldTime = new Date('2001-01-01T00:00:00Z');
    utimesSync(path, oldTime, oldTime);
    const beforeNoop = readFileSync(path);
    const beforeMtime = statSync(path).mtimeMs;
    assert.equal(updateRecordAfterUpgrade(root, update), 0, 'identical version and hash lines are unchanged');
    assert.deepEqual(readFileSync(path), beforeNoop, 'a no-op preserves every byte');
    assert.equal(statSync(path).mtimeMs, beforeMtime, 'a no-op does not call writeFile');

    rmSync(root, { recursive: true, force: true });
  }

  const mixedRoot = mkdtempSync(join(tmpdir(), 'rungs-rec-mixed-noop-'));
  const mixedPath = join(mixedRoot, '.ai', 'rungs.toml');
  mkdirSync(dirname(mixedPath), { recursive: true });
  const mixed = '[modules.session]\r\nversion = "1.2.0"\n[modules.session.hashes]\r\n".ai/session.md" = "new-hash"\n';
  writeFileSync(mixedPath, mixed);
  const mixedTime = new Date('2001-01-01T00:00:00Z');
  utimesSync(mixedPath, mixedTime, mixedTime);
  const mixedMtime = statSync(mixedPath).mtimeMs;
  assert.equal(updateRecordAfterUpgrade(mixedRoot, [{
    module: 'session',
    version: '1.2.0',
    hashes: new Map([['.ai/session.md', 'new-hash']]),
  }]), 0);
  assert.equal(readFileSync(mixedPath, 'utf8'), mixed, 'a mixed-newline semantic no-op remains byte-identical');
  assert.equal(statSync(mixedPath).mtimeMs, mixedMtime, 'a mixed-newline no-op does not write');
  rmSync(mixedRoot, { recursive: true, force: true });
});

test('semantic engine and rule parsing gives CRLF the exact LF verdict', () => {
  const make = (newline) => {
    const root = mkdtempSync(join(tmpdir(), 'rungs-semantic-lines-'));
    const write = (rel, lines) => {
      mkdirSync(dirname(join(root, rel)), { recursive: true });
      writeFileSync(join(root, rel), lines.join(newline) + newline);
    };
    write('.claude/skills/demo/SKILL.md', ['---', 'name: demo', 'description: demo skill', '---', '', '# Demo']);
    write('docs/plan.md', ['---', 'id: PLAN-001', '---', '', '# Plan', '', '## Decision', '', 'Present.']);
    write('.ai/rules/demo.md', [
      '---',
      'description: Demo rule',
      'paths:',
      '  - "src/**"',
      'enforcement: required',
      '---',
      '',
      '# Rule body',
    ]);
    return root;
  };
  const lf = make('\n');
  const crlf = make('\r\n');
  try {
    const skillTable = { scan: ['.claude/skills/*/SKILL.md'], required: ['name', 'description'] };
    const planTable = { scan: ['docs/*.md'], required: ['Decision'], non_empty: true };
    const files = ['.claude/skills/demo/SKILL.md', 'docs/plan.md', '.ai/rules/demo.md'];
    assert.deepEqual(frontmatterSchema(skillTable, crlf, files), frontmatterSchema(skillTable, lf, files));
    assert.deepEqual(ENGINES.sections(planTable, crlf, files), ENGINES.sections(planTable, lf, files));
    assert.deepEqual(readRules(crlf), readRules(lf));
  } finally {
    rmSync(lf, { recursive: true, force: true });
    rmSync(crlf, { recursive: true, force: true });
  }
});

test('applyUpgrade registers gates even when no file is stale', () => {
  const root = mkdtempSync(join(tmpdir(), 'rungs-upg-'));
  mkdirSync(join(root, '.ai'), { recursive: true });
  writeFileSync(join(root, '.ai', 'gates.toml'), '# registry\n');

  const mod = {
    name: 'demo',
    version: '1.1.0',
    dir: join(root, 'nonexistent'),
    params: {},
    gates: [{ id: 'demo-new', kind: 'declared', engine: 'sections', table: 'gates/demo.toml', tier: 'fast', why: 'x' }],
    requires: [],
    detect: {},
  };
  const record = { harnesses: ['claude'], modules: { demo: { version: '1.0.0' } } };
  // Every file current: the exact shape that skipped the apply step entirely.
  const plan = [{ module: 'demo', from: '1.0.0', to: '1.1.0', files: [{ rel: 'a.md', state: 'current' }] }];

  const result = applyUpgrade(root, [mod], record, plan);
  const registry = readFileSync(join(root, '.ai', 'gates.toml'), 'utf8');

  assert.equal(result.written, 0, 'no file was stale, so none is written');
  assert.equal(result.gates, 1, 'the module is still registered');
  assert.match(registry, /demo-new/, 'the new gate reaches the registry');
  assert.match(registry, /rungs:begin demo@1\.1\.0/, 'and the block carries the new version');

  rmSync(root, { recursive: true, force: true });
});

/**
 * WI-050. The board groups rows by status; each item declares its own. Nothing
 * reconciled them, and on 2026-08-16 fourteen rows disagreed — nine under
 * `Proposed`, five under `Planned`, all naming files whose status was `done`,
 * nine of them already in `archive/`.
 *
 * Case C is why the plan's own requirement 4 was dropped: reporting every
 * undeclared heading caught the board's narrative history tables, which are
 * correct. The typo case it was aimed at is case D instead, and that one is
 * exact rather than a guess.
 */
test('board-reconcile catches a mis-grouped row, ignores narrative, and notices a missing group', () => {
  const root = mkdtempSync(join(tmpdir(), 'rungs-board-'));
  mkdirSync(join(root, 'docs', 'backlog', 'items'), { recursive: true });
  mkdirSync(join(root, 'docs', 'backlog', 'archive'), { recursive: true });
  const item = (dir, name, status) =>
    writeFileSync(join(root, 'docs', 'backlog', dir, name), `---\nid: WI-001\nstatus: ${status}\n---\n\nbody\n`);
  item('items', 'WI-002-open.md', 'proposed');
  item('archive', 'WI-001-done.md', 'done');

  const table = {
    file: 'docs/backlog/BACKLOG.md',
    groups: { 'In progress': ['in_progress'], Planned: ['planned'], Proposed: ['proposed'] },
  };
  const board = (body) => writeFileSync(join(root, 'docs', 'backlog', 'BACKLOG.md'), body);
  const fired = () => boardReconcile(table, root, []).findings;
  const head = '## In progress\n\n| — | | |\n\n## Planned\n\n| — | | |\n\n';

  board(`${head}## Proposed\n\n| [WI-001](archive/WI-001-done.md) | x | docs |\n`);
  assert.match(fired()[0].message, /status is 'done'/, 'a done item filed as proposed is caught');

  board(`${head}## Proposed\n\n| [WI-002](items/WI-002-open.md) | x | docs |\n`);
  assert.deepEqual(fired(), [], 'a correctly grouped row passes');

  board(`${head}## Proposed\n\n| — | | |\n\n---\n\n## The first-user path, closed\n\n| [WI-001](archive/WI-001-done.md) | what it fixed |\n`);
  assert.deepEqual(fired(), [], 'a narrative table under an undeclared heading is not a board row');

  board(`## In progress\n\n| — | | |\n\n## Planned\n\n| — | | |\n\n## Propsed\n\n| [WI-001](archive/WI-001-done.md) | x | docs |\n`);
  assert.match(fired()[0].message, /declared group 'Proposed' has no heading/, 'a misspelled heading cannot hide rows');

  rmSync(root, { recursive: true, force: true });
});

/**
 * F-015. `rungs backlog archive` was named in three files shipped into every
 * consumer repo, two of them saying "never by hand", and did not exist.
 *
 * The link rewrite is the whole substance of the command, so this asserts the
 * three spellings of one target that a real repo actually contains — board-
 * relative, parent-relative, and sibling — plus the two things the first
 * implementation got wrong: it must not touch a link whose target did not move,
 * and it must not touch module templates.
 */
test('backlog archive moves finished items and repoints every spelling of a link to them', () => {
  const root = mkdtempSync(join(tmpdir(), 'rungs-arch-'));
  const w = (rel, body) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), body);
  };
  const item = (id, status, extra = '') =>
    `---\nid: ${id}\nstatus: ${status}\ntype: feature\n${extra}---\n\nbody\n`;

  w('docs/backlog/items/WI-001-done.md', item('WI-001', 'done'));
  w('docs/backlog/items/WI-002-open.md', `${item('WI-002', 'planned')}\nSee [one](WI-001-done.md).\n`);
  w('docs/backlog/BACKLOG.md', 'Board: [one](items/WI-001-done.md) and [two](items/WI-002-open.md).\n');
  w('docs/roadmap.md', 'Elsewhere: [one](backlog/items/WI-001-done.md).\n');
  w('docs/backlog/README.md', 'Unrelated: [board](BACKLOG.md).\n');
  w('modules/backlog/files/docs/{{root}}/BACKLOG.md', 'Template: [x](items/{{id_prefix}}-001-x.md).\n');

  const plan = planArchive(root);
  assert.deepEqual(plan.moves.map((m) => m.id), ['WI-001'], 'only the finished item moves');
  assert.equal(plan.moves[0].to, 'docs/backlog/archive/WI-001-done.md', 'basename, not the whole path');

  applyArchive(root, plan);
  const read = (rel) => readFileSync(join(root, rel), 'utf8');

  assert.match(read('docs/backlog/BACKLOG.md'), /\(archive\/WI-001-done\.md\)/, 'board-relative');
  assert.match(read('docs/roadmap.md'), /\(backlog\/archive\/WI-001-done\.md\)/, 'from another directory');
  assert.match(read('docs/backlog/items/WI-002-open.md'), /\(\.\.\/archive\/WI-001-done\.md\)/, 'sibling becomes parent-relative');
  assert.match(read('docs/backlog/BACKLOG.md'), /\(items\/WI-002-open\.md\)/, 'an unmoved target is left alone');
  assert.match(read('docs/backlog/README.md'), /\(BACKLOG\.md\)/, 'a file citing nothing moved is untouched');
  assert.match(
    read('modules/backlog/files/docs/{{root}}/BACKLOG.md'),
    /\(items\/\{\{id_prefix\}\}-001-x\.md\)/,
    'a module template is never rewritten — its links belong to the consumer repo',
  );

  rmSync(root, { recursive: true, force: true });
});

test('backlog archive holds an epic whose children have not all finished', () => {
  const root = mkdtempSync(join(tmpdir(), 'rungs-arch2-'));
  const w = (rel, body) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), body);
  };
  w('docs/backlog/items/WI-010-epic.md', '---\nid: WI-010\nstatus: done\ntype: epic\nchildren: [WI-011, WI-012]\n---\n\nbody\n');
  w('docs/backlog/items/WI-011-a.md', '---\nid: WI-011\nstatus: done\ntype: feature\n---\n\nbody\n');
  w('docs/backlog/items/WI-012-b.md', '---\nid: WI-012\nstatus: planned\ntype: feature\n---\n\nbody\n');

  const plan = planArchive(root);

  assert.deepEqual(plan.moves.map((m) => m.id), ['WI-011'], 'the finished child moves, the epic does not');
  assert.equal(plan.held.length, 1);
  assert.match(plan.held[0].reason, /WI-012/, 'the hold names which child is unfinished');

  rmSync(root, { recursive: true, force: true });
});

// An epic got *more* stuck the more of it landed: the hold searched only `items/`, so every child
// that had already been archived read as unfinished. Measured on this repo — WI-037 was held for
// "unfinished children: WI-038, WI-039, WI-040, WI-042, WI-043", all five of them `done` and
// sitting in `archive/`. A completed epic could never be archived, and the message said the
// opposite of the truth.
test('backlog archive counts an already-archived child as finished, but still holds on an unknown one', () => {
  const root = mkdtempSync(join(tmpdir(), 'rungs-arch3-'));
  const w = (rel, body) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), body);
  };
  w('docs/backlog/items/WI-010-epic.md', '---\nid: WI-010\nstatus: done\ntype: epic\nchildren: [WI-011, WI-012]\n---\n\nbody\n');
  w('docs/backlog/archive/WI-011-a.md', '---\nid: WI-011\nstatus: done\ntype: feature\n---\n\nbody\n');
  w('docs/backlog/archive/WI-012-b.md', '---\nid: WI-012\nstatus: done\ntype: feature\n---\n\nbody\n');

  const plan = planArchive(root);
  assert.deepEqual(plan.held, [], 'children already in archive/ are finished by definition');
  assert.deepEqual(plan.moves.map((m) => m.id), ['WI-010'], 'so the epic can finally be archived');

  // A child nobody can find is still an unknown, and an unknown holds.
  w('docs/backlog/items/WI-020-epic.md', '---\nid: WI-020\nstatus: done\ntype: epic\nchildren: [WI-021]\n---\n\nbody\n');
  const second = planArchive(root);
  assert.equal(second.held.length, 1);
  assert.match(second.held[0].reason, /WI-021/, 'a missing child is not evidence that it finished');

  rmSync(root, { recursive: true, force: true });
});

// The skip for the backlog's own README/TEMPLATE was `/TEMPLATE\.md$/i` against the whole path, so
// it also matched any item whose *filename* ends in `-template.md`. Measured on this repo:
// WI-010-framework-extraction-template.md was `done` and skipped on every run since the command
// shipped, while the command reported "nothing to archive". A regex anchored to the wrong end
// reads as careful and is not.
test('backlog archive skips only the real README and TEMPLATE, not items named like them', () => {
  const root = mkdtempSync(join(tmpdir(), 'rungs-arch4-'));
  const w = (rel, body) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), body);
  };
  w('docs/backlog/items/README.md', '# Items\n');
  w('docs/backlog/TEMPLATE.md', '---\nid: WI-000\nstatus: done\n---\n');
  w('docs/backlog/items/WI-010-extraction-template.md', '---\nid: WI-010\nstatus: done\ntype: docs\n---\n\nbody\n');
  w('docs/backlog/items/WI-011-project-readme.md', '---\nid: WI-011\nstatus: done\ntype: docs\n---\n\nbody\n');

  const ids = planArchive(root).moves.map((m) => m.id).sort();
  assert.deepEqual(ids, ['WI-010', 'WI-011'], 'both items archive despite their filenames');

  rmSync(root, { recursive: true, force: true });
});

/**
 * F-007. `backticked_paths` sat in the table's `check` list, implemented
 * nowhere, so `gates-paths-exist` ran the markdown-link scan instead and
 * reported every link finding a second time. The shape below is not a guess:
 * the first working version produced ten findings on this repo and all ten were
 * wrong, and each exclusion here is one of them.
 */
test('backticked-path checking catches a stale repo path and ignores everything that is not one', () => {
  const root = mkdtempSync(join(tmpdir(), 'rungs-f007-'));
  mkdirSync(join(root, 'docs'), { recursive: true });
  writeFileSync(join(root, 'docs', 'real.md'), 'here\n');
  writeFileSync(
    join(root, 'AGENTS.md'),
    [
      'Read `docs/real.md` before starting.', //          exists
      'Then run `/work-item` on `feature/WI-###-slug`.', // slash command, placeholder
      'Rules render into `.cursor/rules/`.', //           a directory
      'The `Result<T>` type wraps it.', //                not a path
      'See `docs/gone.md` for the rest.', //              THE finding
    ].join('\n\n'),
  );

  const table = { check: ['backticked_paths'], scan: ['AGENTS.md'], path_hint: ['/', '.md'] };
  const { findings } = linkIntegrity(table, root, ['AGENTS.md']);

  assert.equal(findings.length, 1, 'exactly one of the five spans is a stale repo path');
  assert.match(findings[0].message, /docs\/gone\.md/);

  rmSync(root, { recursive: true, force: true });
});

/**
 * F-001. `git branch --merged` is true of a branch cut and never committed to,
 * so the gate fired on every item between `git switch -c` and the first commit
 * — four times in two days. The obvious fix ("has commits ahead of base") is
 * wrong and this test is why: after any merge the branch is zero ahead, so that
 * version would never fire again, silently deleting the check.
 */
test('merged-status ignores a branch that landed nothing, and still catches one that landed work', () => {
  const root = mkdtempSync(join(tmpdir(), 'rungs-f001-'));
  const git = (cmd) => execSync(`git ${cmd}`, { cwd: root, stdio: 'pipe' }).toString().trim();
  const item = 'docs/backlog/items/WI-001-x.md';
  const write = (branch, status) =>
    writeFileSync(join(root, item), `---\nid: WI-001\nbranch: ${branch}\nstatus: ${status}\n---\n\nbody\n`);

  git('init -q -b main .');
  git('config user.email t@t.t');
  git('config user.name t');
  mkdirSync(join(root, 'docs', 'backlog', 'items'), { recursive: true });
  write('', 'planned');
  git('add -A');
  git('commit -qm base');

  const table = { integration_branch: 'main', pre_review_statuses: ['planned', 'in_progress'] };
  const fired = () => gitStatusReconcile(table, root, [item]).findings.length;

  git('switch -q -c feature/WI-001-x main');
  write('feature/WI-001-x', 'in_progress');
  assert.equal(fired(), 0, 'a branch cut and not yet committed to has not landed anything');

  git('add -A');
  git('commit -qm work');
  git('switch -q main');
  git('merge --no-ff -q feature/WI-001-x -m merge');
  assert.equal(fired(), 1, 'a branch that landed work and left the status behind is still caught');

  rmSync(root, { recursive: true, force: true });
});

test('merged-status resolves origin and a sole other remote when no local integration ref exists', () => {
  const root = mkdtempSync(join(tmpdir(), 'rungs-wi067-remote-'));
  const git = (cmd) => execSync(`git ${cmd}`, { cwd: root, stdio: 'pipe' }).toString().trim();
  const item = 'docs/backlog/items/WI-067-x.md';

  git('init -q -b main .');
  git('config user.email t@t.t');
  git('config user.name t');
  mkdirSync(join(root, 'docs', 'backlog', 'items'), { recursive: true });
  writeFileSync(
    join(root, item),
    '---\nid: WI-067\nbranch: feature/WI-067-x\nstatus: in_progress\n---\n\nbody\n',
  );
  git('add -A');
  git('commit -qm base');
  git('switch -q -c feature/WI-067-x');
  writeFileSync(join(root, 'work.txt'), 'landed\n');
  git('add -A');
  git('commit -qm work');
  git('switch -q main');
  git('merge --no-ff -q feature/WI-067-x -m merge');
  const mergedTip = git('rev-parse main');
  git('switch -q -c release-checkout');
  git('remote add origin https://example.invalid/origin.git');
  git('remote add upstream https://example.invalid/upstream.git');
  git(`update-ref refs/remotes/origin/main ${mergedTip}`);
  git('branch -D main');

  const table = { integration_branch: 'main', pre_review_statuses: ['planned', 'in_progress'] };
  const againstOrigin = gitStatusReconcile(table, root, [item]);
  assert.equal(againstOrigin.findings.length, 1, 'origin/main is a usable integration ref');
  assert.match(againstOrigin.findings[0].message, /branch feature\/WI-067-x is merged/);

  git(`update-ref refs/remotes/upstream/main ${mergedTip}`);
  git('update-ref -d refs/remotes/origin/main');
  const againstSoleRemote = gitStatusReconcile(table, root, [item]);
  assert.equal(againstSoleRemote.findings.length, 1, 'one non-origin remote is a usable integration ref');
  assert.match(againstSoleRemote.findings[0].message, /branch feature\/WI-067-x is merged/);

  git('branch -D feature/WI-067-x');
  const withoutItemBranch = gitStatusReconcile(table, root, [item]);
  assert.equal(withoutItemBranch.examined, 1, 'the item is still examined when its branch ref is absent');
  assert.equal(withoutItemBranch.findings.length, 0, 'integration fallback does not invent a missing item branch');

  rmSync(root, { recursive: true, force: true });
});

test('merged-status uses deterministic ref precedence and refuses an ambiguous or absent base', () => {
  const root = mkdtempSync(join(tmpdir(), 'rungs-wi067-precedence-'));
  const git = (cmd) => execSync(`git ${cmd}`, { cwd: root, stdio: 'pipe' }).toString().trim();
  const item = 'docs/backlog/items/WI-067-x.md';

  git('init -q -b main .');
  git('config user.email t@t.t');
  git('config user.name t');
  mkdirSync(join(root, 'docs', 'backlog', 'items'), { recursive: true });
  writeFileSync(
    join(root, item),
    '---\nid: WI-067\nbranch: feature/WI-067-x\nstatus: in_progress\n---\n\nbody\n',
  );
  git('add -A');
  git('commit -qm base');
  const unmergedBase = git('rev-parse main');
  git('switch -q -c feature/WI-067-x');
  writeFileSync(join(root, 'work.txt'), 'landed\n');
  git('add -A');
  git('commit -qm work');
  git('switch -q main');
  git('merge --no-ff -q feature/WI-067-x -m merge');
  const mergedTip = git('rev-parse main');
  git(`update-ref refs/remotes/origin/main ${unmergedBase}`);
  git('remote add origin https://example.invalid/origin.git');
  git('remote add upstream https://example.invalid/upstream.git');
  git(`update-ref refs/remotes/upstream/main ${mergedTip}`);

  const table = { integration_branch: 'main', pre_review_statuses: ['planned', 'in_progress'] };
  const againstLocal = gitStatusReconcile(table, root, [item]);
  assert.equal(againstLocal.findings.length, 1, 'the merged local ref wins over a stale origin ref');
  assert.match(againstLocal.findings[0].message, /branch feature\/WI-067-x is merged/);

  git('switch -q -c release-checkout');
  git('branch -D main');
  assert.equal(
    gitStatusReconcile(table, root, [item]).findings.length,
    0,
    'origin wins over a different non-origin remote when local main is absent',
  );

  git('update-ref -d refs/remotes/origin/main');
  git('remote add fork https://example.invalid/fork.git');
  git(`update-ref refs/remotes/fork/main ${unmergedBase}`);
  const ambiguous = gitStatusReconcile(table, root, [item]);
  assert.equal(ambiguous.examined, 0);
  assert.equal(ambiguous.findings.length, 1);
  assert.match(ambiguous.findings[0].message, /ambiguous across refs\/remotes\/fork\/main, refs\/remotes\/upstream\/main/);

  git('update-ref -d refs/remotes/fork/main');
  git('remote remove fork');
  git('update-ref -d refs/remotes/upstream/main');
  git(`update-ref refs/remotes/upstream/release/main ${mergedTip}`);
  const nestedOnly = gitStatusReconcile(table, root, [item]);
  assert.equal(nestedOnly.examined, 0);
  assert.equal(nestedOnly.findings.length, 1);
  assert.match(nestedOnly.findings[0].message, /has no local or remote-tracking ref/);

  git('update-ref -d refs/remotes/upstream/release/main');
  const absent = gitStatusReconcile(table, root, [item]);
  assert.equal(absent.examined, 0);
  assert.equal(absent.findings.length, 1);
  assert.match(absent.findings[0].message, /has no local or remote-tracking ref/);

  rmSync(root, { recursive: true, force: true });
});

const releaseChangeTable = {
  base_branch: 'main',
  require_when_changed: ['src/**', 'lib/**', 'app/**', 'server/**', 'web/**', 'packages/**'],
  requires_one_of: ['changelog.d/*.md'],
  ignore_when_only: ['docs/**', '**/*.test.*', '**/*.spec.*', '.github/**', '*.md'],
  exempt_marker: 'changelog-ok:',
  message: 'add a changed changelog fragment',
};

function releaseDeltaRepo(baseFiles = {}) {
  const root = mkdtempSync(join(tmpdir(), 'rungs-release-delta-'));
  const git = (...args) => {
    const run = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
    assert.equal(run.status, 0, `git ${args.join(' ')}: ${run.stderr || run.stdout}`);
    return run.stdout.trim();
  };
  const write = (rel, body = 'fixture\n') => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), body);
  };
  git('init', '-q', '-b', 'main', '.');
  git('config', 'user.email', 'release-test@rungs.local');
  git('config', 'user.name', 'rungs-release-test');
  write('.fixture-base', 'base\n');
  for (const [rel, body] of Object.entries(baseFiles)) write(rel, body);
  git('add', '--all');
  git('commit', '-q', '-m', 'base');
  git('switch', '-q', '-c', 'feature/release-test');
  return { root, git, write };
}

test('change-requires-file sees untracked, staged and committed work and requires this branch\'s fragment', () => {
  const { root, git, write } = releaseDeltaRepo();
  try {
    write('src/a.ts');
    assert.equal(changeRequiresFile(releaseChangeTable, root, []).findings.length, 1, 'untracked source engages');

    git('add', '--all');
    assert.equal(changeRequiresFile(releaseChangeTable, root, []).findings.length, 1, 'staged source engages');

    git('commit', '-q', '-m', 'shipping work');
    assert.equal(changeRequiresFile(releaseChangeTable, root, []).findings.length, 1, 'committed source engages');

    write('changelog.d/42.feature.md', '# changed here\n');
    assert.equal(changeRequiresFile(releaseChangeTable, root, []).findings.length, 0, 'untracked companion satisfies');
    git('add', '--all');
    git('commit', '-q', '-m', 'add fragment');
    assert.equal(changeRequiresFile(releaseChangeTable, root, []).findings.length, 0, 'committed companion satisfies');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('change-requires-file rejects inherited, deleted and ignored fragments but accepts a modified one', () => {
  for (const [state, mutate, expected] of [
    ['inherited', () => {}, 1],
    ['deleted', ({ root }) => rmSync(join(root, 'changelog.d', 'old.md')), 1],
    ['modified', ({ write }) => write('changelog.d/old.md', '# changed on this branch\n'), 0],
  ]) {
    const fixture = releaseDeltaRepo({ 'changelog.d/old.md': '# old fragment\n' });
    try {
      fixture.write('src/a.ts');
      mutate(fixture);
      assert.equal(
        changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length,
        expected,
        `${state} fragment verdict`,
      );
    } finally {
      rmSync(fixture.root, { recursive: true, force: true });
    }
  }

  const ignored = releaseDeltaRepo({ '.gitignore': 'changelog.d/*.md\n' });
  try {
    ignored.write('src/a.ts');
    ignored.write('changelog.d/ignored.md', '# ignored fragment\n');
    assert.equal(changeRequiresFile(releaseChangeTable, ignored.root, []).findings.length, 1, 'ignored fragment is not changed evidence');
  } finally {
    rmSync(ignored.root, { recursive: true, force: true });
  }
});

test('Git path parsing preserves literal backslashes instead of aliasing a different path', () => {
  assert.deepEqual(
    parseGitPathList('src/a.ts\0changelog.d\\old.md\0'),
    ['src/a.ts', 'changelog.d\\old.md'],
  );
});

test('change-requires-file excludes fragments inherited from the configured integration branch', () => {
  const fixture = releaseDeltaRepo();
  try {
    fixture.git('branch', '-m', 'candidate/0.4.0');
    fixture.write('src/prior.ts');
    fixture.write('changelog.d/prior.md', '# prior candidate work\n');
    fixture.git('add', '--all');
    fixture.git('commit', '-q', '-m', 'prior candidate work');
    fixture.git('switch', '-q', '-c', 'feature/next');
    fixture.write('src/next.ts');

    const againstIntegration = changeRequiresFile(
      { ...releaseChangeTable, base_branch: 'candidate/0.4.0' },
      fixture.root,
      [],
    );
    assert.equal(againstIntegration.findings.length, 1, 'the child feature still owes its own fragment');

    const againstStable = changeRequiresFile(releaseChangeTable, fixture.root, []);
    assert.equal(againstStable.findings.length, 0, 'the older candidate fragment demonstrates the stable-line false green');

    assert.match(
      readFileSync(resolve('modules/release/gates/release.toml'), 'utf8'),
      /base_branch\s*=\s*"\{\{backlog\.integration_branch\}\}"/,
      'the shipped table must use the branch work is cut from and merged into',
    );
  } finally {
    rmSync(fixture.root, { recursive: true, force: true });
  }
});

test('a POSIX backslash filename cannot impersonate a changed release fragment', {
  skip: process.platform === 'win32',
}, () => {
  const fixture = releaseDeltaRepo({ 'changelog.d/old.md': '# inherited fragment\n' });
  try {
    fixture.write('src/a.ts');
    fixture.write('changelog.d\\old.md', '# different POSIX filename\n');
    assert.equal(changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length, 1);
  } finally {
    rmSync(fixture.root, { recursive: true, force: true });
  }
});

test('change-requires-file ignores non-shipping work and requires an exemption reason on the same line', () => {
  const { root, write } = releaseDeltaRepo();
  try {
    write('docs/a.md', '# docs\n');
    write('src/a.test.ts', 'test only\n');
    assert.equal(changeRequiresFile(releaseChangeTable, root, []).findings.length, 0, 'ignore-only changes pass');

    write('src/a.ts', '// changelog-ok:\nconst laterLineIsNotAReason = true;\n');
    assert.equal(changeRequiresFile(releaseChangeTable, root, []).findings.length, 1, 'bare marker cannot borrow next line');
    for (const bareWrapper of [
      '<!-- changelog-ok: -->\n',
      '/* changelog-ok: */\n',
      '"changelog-ok:"\n',
      '/* changelog-ok: */ const shipped = true;\n',
      '<!-- changelog-ok: --><div>shipped</div>\n',
      '"changelog-ok:"; doWork()\n',
    ]) {
      write('src/a.ts', bareWrapper);
      assert.equal(changeRequiresFile(releaseChangeTable, root, []).findings.length, 1, `${bareWrapper.trim()} is not a reason`);
    }
    write('src/a.ts', '// changelog-ok: internal rename, no user-visible effect\n');
    assert.equal(changeRequiresFile(releaseChangeTable, root, []).findings.length, 0, 'same-line reason exempts');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('change-requires-file rejects inherited exemption evidence through the production runner', () => {
  const registry = [
    '[[gates]]',
    'id = "release-changelog-fragment"',
    'kind = "declared"',
    'engine = "change-requires-file"',
    'table = "release/release.toml"',
    '',
  ].join('\n');
  const fixture = releaseDeltaRepo({
    '.ai/gates.toml': registry,
    'src/a.ts': '// changelog-ok: historical internal rename\nexport const value = 1;\n',
  });
  try {
    fixture.write(
      'src/a.ts',
      '// changelog-ok: historical internal rename\nexport const value = 2;\n',
    );

    assert.equal(
      changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length,
      1,
      'an unchanged reason inherited from main is not evidence for this branch',
    );
    fixture.write(
      'src/a.ts',
      '// changelog-ok: historical internal rename\n// changelog-ok: historical internal rename\nexport const value = 2;\n',
    );
    assert.equal(
      changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length,
      1,
      'duplicating an inherited reason in the same file is still reuse',
    );
    const production = runGates(fixture.root).find((run) => run.id === 'release-changelog-fragment');
    assert.equal(production?.status, 'fail', 'the F-043 shape must fail through production runGates');

    fixture.write(
      'src/a.ts',
      '// changelog-ok: value is now cached internally; output is unchanged\nexport const value = 2;\n',
    );
    assert.equal(changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length, 0, 'unstaged reason edit');
    fixture.git('add', '--all');
    assert.equal(changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length, 0, 'staged reason edit');
    fixture.git('commit', '-q', '-m', 'change reason with implementation');
    assert.equal(changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length, 0, 'committed reason edit');
  } finally {
    rmSync(fixture.root, { recursive: true, force: true });
  }

  const quoted = releaseDeltaRepo({
    'src/a.ts': 'const note = "prefix changelog-ok: historical internal rename"; export const value = 1;\n',
  });
  try {
    quoted.write(
      'src/a.ts',
      'const note = "prefix changelog-ok: historical internal rename"; export const value = 2;\n',
    );
    assert.equal(changeRequiresFile(releaseChangeTable, quoted.root, []).findings.length, 1, 'quoted code suffix only');
    quoted.write(
      'src/a.ts',
      'const note = "prefix changelog-ok: private cache only"; export const value = 2;\n',
    );
    assert.equal(changeRequiresFile(releaseChangeTable, quoted.root, []).findings.length, 0, 'quoted reason changed');
  } finally {
    rmSync(quoted.root, { recursive: true, force: true });
  }
});

test('release exemption provenance isolates a reason from unrelated same-line edits', () => {
  const fixture = releaseDeltaRepo({
    'src/a.ts': '/* changelog-ok: historical internal rename */ export const value = 1;\n',
  });
  try {
    fixture.write(
      'src/a.ts',
      '/* changelog-ok: historical internal rename */ export const value = 2;\n',
    );
    assert.equal(changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length, 1, 'code suffix only');

    fixture.write(
      'src/a.ts',
      '  /* changelog-ok: historical internal rename */ export const value = 1;  \n',
    );
    assert.equal(changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length, 1, 'formatting only');

    fixture.write(
      'src/a.ts',
      '/* changelog-ok: value now comes from a private cache */ export const value = 2;\n',
    );
    assert.equal(changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length, 0, 'reason changed');
  } finally {
    rmSync(fixture.root, { recursive: true, force: true });
  }
});

test('release exemption provenance carries multiline wrapper state across the document', () => {
  const wrappers = [
    ['block comment', (reason, value) => `/*\n * changelog-ok: ${reason} */ export const value = ${value};\n`],
    ['HTML comment', (reason, value) => `<!--\nchangelog-ok: ${reason} --><div>${value}</div>\n`],
    ['quoted string', (reason, value) => `const note = \`prefix\nchangelog-ok: ${reason}\`; export const value = ${value};\n`],
  ];

  for (const [label, source] of wrappers) {
    const fixture = releaseDeltaRepo({
      'src/a.ts': source('historical internal rename', 1),
    });
    try {
      fixture.write('src/a.ts', source('historical internal rename', 2));
      assert.equal(changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length, 1, `${label} code-only unstaged`);
      fixture.git('add', '--all');
      assert.equal(changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length, 1, `${label} code-only staged`);
      fixture.git('commit', '-q', '-m', `${label} code-only edit`);
      assert.equal(changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length, 1, `${label} code-only committed`);

      fixture.write('src/a.ts', source('this branch now uses a private cache', 2));
      assert.equal(changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length, 0, `${label} novel reason unstaged`);
      fixture.git('add', '--all');
      assert.equal(changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length, 0, `${label} novel reason staged`);
      fixture.git('commit', '-q', '-m', `${label} novel reason`);
      assert.equal(changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length, 0, `${label} novel reason committed`);
    } finally {
      rmSync(fixture.root, { recursive: true, force: true });
    }
  }
});

test('untracked exemption evidence must be contained regular UTF-8 text', (t) => {
  for (const [label, baseFiles, rel, body] of [
    ['NUL binary', {}, 'notes/zero-byte.txt', Buffer.from('// changelog-ok: NUL binary\0payload\n')],
    [
      'invalid UTF-8',
      {},
      'notes/invalid.txt',
      Buffer.concat([Buffer.from('// changelog-ok: invalid UTF-8 '), Buffer.from([0xff]), Buffer.from('\n')]),
    ],
    ['binary attribute', { '.gitattributes': '*.dat binary\n' }, 'notes/attribute.dat', '// changelog-ok: attributes declare this binary\n'],
  ]) {
    const binary = releaseDeltaRepo(baseFiles);
    try {
      binary.write('src/a.ts', 'export const changed = true;\n');
      binary.write(rel, body);
      assert.equal(changeRequiresFile(releaseChangeTable, binary.root, []).findings.length, 1, `${label} untracked`);
      binary.git('add', '--all');
      assert.equal(changeRequiresFile(releaseChangeTable, binary.root, []).findings.length, 1, `${label} staged`);
      binary.git('commit', '-q', '-m', `${label} fixture`);
      assert.equal(changeRequiresFile(releaseChangeTable, binary.root, []).findings.length, 1, `${label} committed`);
    } finally {
      rmSync(binary.root, { recursive: true, force: true });
    }
  }

  const fixture = releaseDeltaRepo();
  const outside = mkdtempSync(join(tmpdir(), 'rungs-release-outside-'));
  try {
    fixture.write('src/a.ts', 'export const changed = true;\n');
    fixture.write('notes/outside-placeholder.txt', 'placeholder\n');
    rmSync(join(fixture.root, 'notes', 'outside-placeholder.txt'));
    writeFileSync(join(outside, 'evidence.txt'), '// changelog-ok: evidence lives outside the repository\n');
    try {
      symlinkSync(outside, join(fixture.root, 'notes', 'outside'), process.platform === 'win32' ? 'junction' : 'dir');
      assert.equal(changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length, 1, 'external alias evidence');
      rmSync(join(fixture.root, 'notes', 'outside'));
    } catch (error) {
      t.diagnostic(`directory alias probe unavailable: ${error instanceof Error ? error.message : error}`);
    }

    if (process.platform !== 'win32') {
      symlinkSync('changelog-ok: symlink target text', join(fixture.root, 'notes', 'link-evidence'));
      assert.equal(changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length, 1, 'untracked symlink');
      fixture.git('add', '--all');
      assert.equal(changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length, 1, 'staged symlink');
      fixture.git('commit', '-q', '-m', 'symlink fixture');
      assert.equal(changeRequiresFile(releaseChangeTable, fixture.root, []).findings.length, 1, 'committed symlink');
    }
  } finally {
    rmSync(fixture.root, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
});

test('Git object modes reject symlink evidence even when checkout materializes a regular file', () => {
  const ordinary = releaseDeltaRepo();
  try {
    ordinary.write('src/a.ts', 'export const changed = true;\n');
    ordinary.write('notes/evidence.txt', 'changelog-ok: ordinary tracked evidence is valid\n');
    assert.equal(changeRequiresFile(releaseChangeTable, ordinary.root, []).findings.length, 0, 'ordinary untracked file');
    ordinary.git('add', '--all');
    assert.equal(changeRequiresFile(releaseChangeTable, ordinary.root, []).findings.length, 0, 'ordinary staged blob');
    ordinary.git('commit', '-q', '-m', 'ordinary evidence');
    assert.equal(changeRequiresFile(releaseChangeTable, ordinary.root, []).findings.length, 0, 'ordinary committed blob');
  } finally {
    rmSync(ordinary.root, { recursive: true, force: true });
  }

  const linked = releaseDeltaRepo();
  try {
    linked.write('src/a.ts', 'export const changed = true;\n');
    linked.git('add', 'src/a.ts');
    linked.git('config', 'core.symlinks', 'false');
    mkdirSync(join(linked.root, 'notes'), { recursive: true });
    const target = 'changelog-ok: a tracked link is not release evidence\n';
    const oid = execFileSync('git', ['hash-object', '-w', '--stdin'], {
      cwd: linked.root,
      encoding: 'utf8',
      input: target,
    }).trim();
    linked.git('update-index', '--add', '--cacheinfo', '120000', oid, 'notes/link-evidence');
    linked.git('checkout-index', '--force', '--', 'notes/link-evidence');
    assert.equal(lstatSync(join(linked.root, 'notes', 'link-evidence')).isFile(), true, 'probe uses no OS symlink privilege');
    assert.match(linked.git('ls-files', '--stage', '--', 'notes/link-evidence'), /^120000 /, 'the index retains Git symlink mode');
    assert.equal(changeRequiresFile(releaseChangeTable, linked.root, []).findings.length, 1, 'staged symlink mode');

    linked.git('commit', '-q', '-m', 'tracked symlink evidence');
    assert.match(linked.git('ls-tree', 'HEAD', '--', 'notes/link-evidence'), /^120000 /, 'the tree retains Git symlink mode');
    assert.equal(changeRequiresFile(releaseChangeTable, linked.root, []).findings.length, 1, 'committed symlink mode');
  } finally {
    rmSync(linked.root, { recursive: true, force: true });
  }

  const linkToFile = releaseDeltaRepo();
  try {
    linkToFile.write('src/a.ts', 'export const changed = true;\n');
    linkToFile.git('add', 'src/a.ts');
    linkToFile.git('config', 'core.symlinks', 'false');
    mkdirSync(join(linkToFile.root, 'notes'), { recursive: true });
    const linkTarget = 'changelog-ok: initial tracked link is not release evidence\n';
    const linkOid = execFileSync('git', ['hash-object', '-w', '--stdin'], {
      cwd: linkToFile.root,
      encoding: 'utf8',
      input: linkTarget,
    }).trim();
    linkToFile.git('update-index', '--add', '--cacheinfo', '120000', linkOid, 'notes/mode-change');
    linkToFile.git('checkout-index', '--force', '--', 'notes/mode-change');
    linkToFile.git('commit', '-q', '-m', 'commit link before conversion');
    assert.equal(changeRequiresFile(releaseChangeTable, linkToFile.root, []).findings.length, 1, 'committed link before conversion');

    const fileText = 'changelog-ok: converted ordinary file is branch-local evidence\n';
    linkToFile.write('notes/mode-change', fileText);
    assert.equal(lstatSync(join(linkToFile.root, 'notes', 'mode-change')).isFile(), true);
    assert.equal(changeRequiresFile(releaseChangeTable, linkToFile.root, []).findings.length, 1, 'unstaged conversion still has a symlink index entry');
    const fileOid = execFileSync('git', ['hash-object', '-w', '--stdin'], {
      cwd: linkToFile.root,
      encoding: 'utf8',
      input: fileText,
    }).trim();
    linkToFile.git('update-index', '--cacheinfo', '100644', fileOid, 'notes/mode-change');
    assert.match(linkToFile.git('ls-files', '--stage', '--', 'notes/mode-change'), /^100644 /);
    assert.equal(changeRequiresFile(releaseChangeTable, linkToFile.root, []).findings.length, 0, 'staged ordinary mode overrides historical HEAD link mode');
    linkToFile.git('commit', '-q', '-m', 'convert link to file');
    assert.equal(changeRequiresFile(releaseChangeTable, linkToFile.root, []).findings.length, 0, 'committed ordinary conversion');
  } finally {
    rmSync(linkToFile.root, { recursive: true, force: true });
  }

  const fileToLink = releaseDeltaRepo();
  try {
    fileToLink.write('src/a.ts', 'export const changed = true;\n');
    fileToLink.write('notes/mode-change', 'changelog-ok: initial ordinary evidence\n');
    fileToLink.git('add', '--all');
    fileToLink.git('commit', '-q', '-m', 'commit ordinary evidence before conversion');
    fileToLink.git('config', 'core.symlinks', 'false');

    const target = 'changelog-ok: proposed link target is not release evidence\n';
    fileToLink.write('notes/mode-change', target);
    assert.equal(changeRequiresFile(releaseChangeTable, fileToLink.root, []).findings.length, 0, 'unstaged regular leaf retains ordinary index mode');
    const targetOid = execFileSync('git', ['hash-object', '-w', '--stdin'], {
      cwd: fileToLink.root,
      encoding: 'utf8',
      input: target,
    }).trim();
    fileToLink.git('update-index', '--cacheinfo', '120000', targetOid, 'notes/mode-change');
    assert.equal(lstatSync(join(fileToLink.root, 'notes', 'mode-change')).isFile(), true, 'staged link remains a regular Windows working leaf');
    assert.match(fileToLink.git('ls-files', '--stage', '--', 'notes/mode-change'), /^120000 /);
    assert.equal(changeRequiresFile(releaseChangeTable, fileToLink.root, []).findings.length, 1, 'staged conversion to link');
    fileToLink.git('commit', '-q', '-m', 'convert file to link');
    assert.equal(changeRequiresFile(releaseChangeTable, fileToLink.root, []).findings.length, 1, 'committed conversion to link');
  } finally {
    rmSync(fileToLink.root, { recursive: true, force: true });
  }
});

test('release exemption provenance rejects moved and copied history but accepts new untracked evidence', () => {
  const historical = '// changelog-ok: historical internal rename\n';

  const moved = releaseDeltaRepo({
    'src/a.ts': `${historical}export const value = 1;\n`,
  });
  try {
    moved.write('src/a.ts', `export const value = 2;\n${historical}`);
    assert.equal(changeRequiresFile(releaseChangeTable, moved.root, []).findings.length, 1, 'line move');

    moved.git('mv', 'src/a.ts', 'src/renamed.ts');
    assert.equal(changeRequiresFile(releaseChangeTable, moved.root, []).findings.length, 1, 'pure rename');

    moved.write(
      'src/renamed.ts',
      '// changelog-ok: renamed to align the private module boundary\nexport const value = 2;\n',
    );
    assert.equal(changeRequiresFile(releaseChangeTable, moved.root, []).findings.length, 0, 'reason edit during rename');
  } finally {
    rmSync(moved.root, { recursive: true, force: true });
  }

  const copied = releaseDeltaRepo({
    'src/source.ts': `${historical}export const source = 1;\n`,
  });
  try {
    copied.write('src/change.ts', 'export const changed = true;\n');
    copied.write('src/copied.ts', `${historical}export const source = 1;\n`);
    assert.equal(changeRequiresFile(releaseChangeTable, copied.root, []).findings.length, 1, 'untracked historical copy');
    copied.git('add', '--all');
    assert.equal(changeRequiresFile(releaseChangeTable, copied.root, []).findings.length, 1, 'staged historical copy');
  } finally {
    rmSync(copied.root, { recursive: true, force: true });
  }

  const untracked = releaseDeltaRepo();
  try {
    untracked.write('src/a.ts', 'export const changed = true;\n');
    untracked.write('notes/exemption.txt', '// changelog-ok: internal cache only; output is unchanged\n');
    assert.equal(changeRequiresFile(releaseChangeTable, untracked.root, []).findings.length, 0, 'new untracked evidence');
    untracked.git('add', '--all');
    assert.equal(changeRequiresFile(releaseChangeTable, untracked.root, []).findings.length, 0, 'new staged evidence');
    untracked.git('commit', '-q', '-m', 'branch-local exemption');
    assert.equal(changeRequiresFile(releaseChangeTable, untracked.root, []).findings.length, 0, 'new committed evidence');
  } finally {
    rmSync(untracked.root, { recursive: true, force: true });
  }

  const duplicate = releaseDeltaRepo({
    'docs/history.md': historical,
  });
  try {
    duplicate.write('src/a.ts', 'export const changed = true;\n');
    duplicate.write(
      'notes/new-evidence.md',
      `${historical}This is a new decision.\nIt has independent context.\nIt names the current branch.\n`,
    );
    assert.equal(changeRequiresFile(releaseChangeTable, duplicate.root, []).findings.length, 1, 'globally reused reason while untracked');
    duplicate.git('add', '--all');
    assert.equal(changeRequiresFile(releaseChangeTable, duplicate.root, []).findings.length, 1, 'globally reused reason while staged');
    duplicate.git('commit', '-q', '-m', 'new coincidentally identical reason');
    assert.equal(changeRequiresFile(releaseChangeTable, duplicate.root, []).findings.length, 1, 'globally reused reason while committed');
    duplicate.write(
      'notes/new-evidence.md',
      '// changelog-ok: this branch has distinct independent context\n',
    );
    assert.equal(changeRequiresFile(releaseChangeTable, duplicate.root, []).findings.length, 0, 'reworded branch-local reason');
  } finally {
    rmSync(duplicate.root, { recursive: true, force: true });
  }
});

test('change-requires-file refuses missing or malformed pattern configuration', () => {
  const { root } = releaseDeltaRepo();
  try {
    for (const broken of [
      { ...releaseChangeTable, require_when_changed: [] },
      { ...releaseChangeTable, requires_one_of: undefined },
      { ...releaseChangeTable, ignore_when_only: [''] },
      { ...releaseChangeTable, exempt_marker: '' },
      { ...releaseChangeTable, exempt_marker: 42 },
    ]) {
      const result = changeRequiresFile(broken, root, []);
      assert.equal(result.examined, 0);
      assert.equal(result.findings.length, 1);
      assert.match(result.findings[0].message, /change-requires-file/);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('change-requires-file resolves remote-only bases and refuses ambiguous or absent refs', () => {
  const { root, git, write } = releaseDeltaRepo();
  try {
    const base = git('rev-parse', 'main');
    write('src/a.ts');
    git('add', '--all');
    git('commit', '-q', '-m', 'shipping work');
    git('remote', 'add', 'origin', 'https://example.invalid/origin.git');
    git('update-ref', 'refs/remotes/origin/main', base);
    git('branch', '-D', 'main');

    const origin = changeRequiresFile(releaseChangeTable, root, []);
    assert.equal(origin.findings.length, 1, 'exact origin/main is evaluated');
    assert.ok(origin.examined > 0);

    write('src/a.ts', '// changelog-ok: internal cache only; output is unchanged\n');
    assert.equal(
      changeRequiresFile(releaseChangeTable, root, []).findings.length,
      0,
      'exact origin/main preserves branch-local exemption provenance',
    );

    git('update-ref', '-d', 'refs/remotes/origin/main');
    git('remote', 'add', 'upstream', 'https://example.invalid/upstream.git');
    git('remote', 'add', 'fork', 'https://example.invalid/fork.git');
    git('update-ref', 'refs/remotes/upstream/main', base);
    git('update-ref', 'refs/remotes/fork/main', base);
    const ambiguous = changeRequiresFile(releaseChangeTable, root, []);
    assert.equal(ambiguous.examined, 0);
    assert.match(ambiguous.findings[0].message, /ambiguous across/);

    git('update-ref', '-d', 'refs/remotes/fork/main');
    const soleRemote = changeRequiresFile(releaseChangeTable, root, []);
    assert.equal(soleRemote.findings.length, 0, 'a sole non-origin remote preserves branch-local exemption provenance');
    assert.ok(soleRemote.examined > 0);

    git('update-ref', '-d', 'refs/remotes/upstream/main');
    const absent = changeRequiresFile(releaseChangeTable, root, []);
    assert.equal(absent.examined, 0);
    assert.match(absent.findings[0].message, /has no local or remote-tracking ref/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release fixtures execute and every engine uses the strict shared table selector', () => {
  // `shell-safety` used to be excluded here because the mapping existed and the
  // engine did not (F-054). WI-086 implemented it, so the two sets are equal again.
  assert.deepEqual(
    Object.keys(ENGINE_TABLE_KEYS).sort(),
    Object.keys(ENGINES).sort(),
    'an implemented engine cannot exist without an explicit section mapping',
  );
  assert.throws(
    () => selectEngineTable({}, 'unknown-engine', 'demo'),
    /no table-section mapping/,
  );
  assert.throws(
    () => selectEngineTable({}, 'changelog-freshness', 'release-fragment-current'),
    /requires table section 'changelog_freshness'/,
  );

  const table = loadTable('release/release.toml', resolve('.'));
  const blocks = table.self_test
    .filter((block) => block.gate === 'release-changelog-fragment')
    .map((block) => ({ expect: block.expect, fixture: block.fixture }));
  const results = runSelfTests(
    'release-changelog-fragment',
    'change-requires-file',
    selectEngineTable(table, 'change-requires-file', 'release-changelog-fragment'),
    blocks,
  );
  assert.equal(results.length, 8);
  assert.deepEqual(results.map((result) => result.outcome), Array(8).fill('ok'));

  const freshnessBlocks = table.self_test
    .filter((block) => block.gate === 'release-fragment-current')
    .map((block) => ({ expect: block.expect, fixture: block.fixture }));
  const freshness = runSelfTests(
    'release-fragment-current',
    'changelog-freshness',
    selectEngineTable(table, 'changelog-freshness', 'release-fragment-current'),
    freshnessBlocks,
  );
  assert.equal(freshness.length, 17);
  assert.deepEqual(freshness.map((result) => result.outcome), Array(17).fill('ok'));

  const versionBlocks = table.self_test
    .filter((block) => block.gate === 'release-version-consistent')
    .map((block) => ({ expect: block.expect, fixture: block.fixture }));
  const versionResults = runSelfTests(
    'release-version-consistent',
    'computed-claim',
    selectEngineTable(table, 'computed-claim', 'release-version-consistent'),
    versionBlocks,
  );
  assert.equal(versionResults.length, 14);
  assert.deepEqual(versionResults.map((result) => result.outcome), Array(14).fill('ok'));
});

const versionSources = {
  id: 'version',
  sources: [
    { file: 'package.json', path: 'version' },
    { file: '*/package.json', path: 'version' },
    { file: 'Directory.Build.props', xpath: '//Version' },
    { file: 'pyproject.toml', path: 'project.version' },
  ],
  rule: 'all-agree',
  exclude: [],
};

function versionSourceRepo(entries) {
  const root = mkdtempSync(join(tmpdir(), 'rungs-version-sources-'));
  for (const [rel, content] of Object.entries(entries)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), content);
  }
  return root;
}

test('the shared version reader parses JSON, TOML and XML and distinguishes invalid evidence', () => {
  const root = versionSourceRepo({
    'package.json': JSON.stringify({ version: '1.2.3' }),
    'pyproject.toml': '[project]\nversion = "1.2.3"\n',
    'Directory.Build.props': '<Project><PropertyGroup><Version>1.2.3</Version></PropertyGroup></Project>',
    'missing.json': JSON.stringify({ name: 'fixture' }),
    'invalid.json': JSON.stringify({ version: {} }),
    'broken.toml': '[project',
    'version.txt': 'version=1.2.3\n',
    'unclosed.xml': '<Project><Version>1.2.3</Version>',
    'garbage.xml': 'garbage <Version>1.2.3</Version>',
    'comment.xml': '<Project><!-- <Version>9.9.9</Version> --></Project>',
    'cdata.xml': '<Project><![CDATA[<Version>9.9.9</Version>]]></Project>',
    'nested.xml': '<Project><Version><Value>1.2.3</Value></Version></Project>',
    'duplicate.xml': '<Project><Version>1.2.3</Version><Version>1.2.3</Version></Project>',
    'entity.xml': '<!DOCTYPE Project [<!ENTITY v "1.2.3">]><Project><Version>&v;</Version></Project>',
  });
  try {
    assert.deepEqual(readVersionSource(root, 'package.json', { path: 'version' }), { ok: true, value: '1.2.3' });
    assert.deepEqual(readVersionSource(root, 'pyproject.toml', { path: 'project.version' }), { ok: true, value: '1.2.3' });
    assert.deepEqual(readVersionSource(root, 'Directory.Build.props', { xpath: '//Version' }), { ok: true, value: '1.2.3' });
    assert.match(readVersionSource(root, 'missing.json', { path: 'version' }).reason, /does not contain configured path/);
    assert.match(readVersionSource(root, 'invalid.json', { path: 'version' }).reason, /not a non-empty string or finite number/);
    assert.match(readVersionSource(root, 'broken.toml', { path: 'project.version' }).reason, /invalid TOML/);
    assert.match(readVersionSource(root, 'version.txt', { path: 'version' }).reason, /use JSON or TOML/);
    assert.match(readVersionSource(root, 'unclosed.xml', { xpath: '//Version' }).reason, /invalid XML/);
    assert.match(readVersionSource(root, 'garbage.xml', { xpath: '//Version' }).reason, /invalid XML/);
    assert.match(readVersionSource(root, 'comment.xml', { xpath: '//Version' }).reason, /does not contain configured element/);
    assert.match(readVersionSource(root, 'cdata.xml', { xpath: '//Version' }).reason, /does not contain configured element/);
    assert.match(readVersionSource(root, 'nested.xml', { xpath: '//Version' }).reason, /contains nested XML/);
    assert.match(readVersionSource(root, 'duplicate.xml', { xpath: '//Version' }).reason, /matched 2 values/);
    assert.match(readVersionSource(root, 'entity.xml', { xpath: '//Version' }).reason, /invalid XML/);
    assert.match(readVersionSource(root, 'package.json', {}).reason, /neither `path` nor `xpath`/);
    assert.match(
      readVersionSource(root, 'package.json', { path: 'version', xpath: '//Version' }).reason,
      /both `path` and `xpath`/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('computed-claim counts every matched format, fails closed and preserves optional globs and exclusions', () => {
  const equalRoot = versionSourceRepo({
    'package.json': JSON.stringify({ version: '1.2.3' }),
    'pyproject.toml': '[project]\nversion = "1.2.3"\n',
    'Directory.Build.props': '<Project><PropertyGroup><Version>1.2.3</Version></PropertyGroup></Project>',
  });
  const invalidRoot = versionSourceRepo({ 'package.json': '{' });
  const unsupportedRoot = versionSourceRepo({ 'version.txt': 'version=1.2.3\n' });
  const emptyRoot = versionSourceRepo({ 'README.md': '# no configured source\n' });
  const excludedRoot = versionSourceRepo({
    'package.json': JSON.stringify({ version: '1.2.3' }),
    'web/package.json': JSON.stringify({ version: '9.9.9' }),
  });
  try {
    const equal = computedClaim(versionSources, equalRoot, ['package.json', 'pyproject.toml', 'Directory.Build.props']);
    assert.equal(equal.examined, 3);
    assert.deepEqual(equal.findings, []);

    const invalid = computedClaim(versionSources, invalidRoot, ['package.json']);
    assert.equal(invalid.examined, 1, 'a matched malformed source is examined evidence');
    assert.equal(invalid.findings.length, 1);
    assert.match(invalid.findings[0].message, /invalid JSON/);

    const unsupported = computedClaim(
      { ...versionSources, sources: [{ file: 'version.txt', path: 'version' }] },
      unsupportedRoot,
      ['version.txt'],
    );
    assert.equal(unsupported.examined, 1);
    assert.match(unsupported.findings[0].message, /use JSON or TOML/);

    const empty = computedClaim(versionSources, emptyRoot, ['README.md']);
    assert.equal(empty.examined, 0);
    assert.match(empty.findings[0].message, /no configured version sources/);

    const excluded = computedClaim(
      { ...versionSources, exclude: ['web/package.json'] },
      excludedRoot,
      ['package.json', 'web/package.json'],
    );
    assert.equal(excluded.examined, 1);
    assert.deepEqual(excluded.findings, []);
  } finally {
    rmSync(equalRoot, { recursive: true, force: true });
    rmSync(invalidRoot, { recursive: true, force: true });
    rmSync(unsupportedRoot, { recursive: true, force: true });
    rmSync(emptyRoot, { recursive: true, force: true });
    rmSync(excludedRoot, { recursive: true, force: true });
  }
});

test('runGates fails the exact F-047 package and pyproject disagreement', () => {
  const root = versionSourceRepo({
    'package.json': JSON.stringify({ version: '1.0.0' }),
    'pyproject.toml': '[project]\nversion = "2.0.0"\n',
    '.ai/gates.toml': '[[gates]]\nid = "release-version-consistent"\nkind = "declared"\nengine = "computed-claim"\ntable = "release/release.toml"\n',
  });
  try {
    const [result] = runGates(root);
    assert.equal(result.status, 'fail');
    assert.equal(result.examined, 2);
    assert.match(result.findings[0].message, /package\.json=1\.0\.0/);
    assert.match(result.findings[0].message, /pyproject\.toml=2\.0\.0/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('consumer-configured version exclusions reach production runGates and remain narrow', () => {
  const makeRoot = (versionExclude, packages) =>
    versionSourceRepo({
      ...Object.fromEntries(
        Object.entries(packages).map(([rel, version]) => [rel, JSON.stringify({ version })]),
      ),
      '.ai/gates.toml': '[[gates]]\nid = "release-version-consistent"\nkind = "declared"\nengine = "computed-claim"\ntable = "release/release.toml"\n',
      '.ai/rungs.toml': `[repo]\nharnesses = ["agents-md"]\n\n[modules.release]\nversion = "1.6.0"\nstate = "managed"\nparams = { version_exclude = "${versionExclude}" }\n`,
    });
  const excludedRoot = makeRoot('{web,docs}/package.json', {
    'package.json': '1.2.3',
    'web/package.json': '0.0.1',
    'docs/package.json': '0.0.2',
  });
  const narrowRoot = makeRoot('web/package.json', {
    'package.json': '1.2.3',
    'web/package.json': '0.0.1',
    'api/package.json': '9.9.9',
  });
  try {
    const [excluded] = runGates(excludedRoot);
    assert.equal(excluded.status, 'pass');
    assert.equal(excluded.examined, 1);

    const [narrow] = runGates(narrowRoot);
    assert.equal(narrow.status, 'fail');
    assert.equal(narrow.examined, 2);
    assert.match(narrow.findings[0].message, /package\.json=1\.2\.3/);
    assert.match(narrow.findings[0].message, /api\/package\.json=9\.9\.9/);
    assert.doesNotMatch(narrow.findings[0].message, /web\/package\.json/);
  } finally {
    rmSync(excludedRoot, { recursive: true, force: true });
    rmSync(narrowRoot, { recursive: true, force: true });
  }
});

test('the production runner rejects the equal-version F-025 shape and eject keeps strict table selection', () => {
  const staleRoot = mkdtempSync(join(tmpdir(), 'rungs-stale-fragment-'));
  const malformedRoot = mkdtempSync(join(tmpdir(), 'rungs-malformed-release-version-'));
  const ejectRoot = mkdtempSync(join(tmpdir(), 'rungs-ejected-selector-'));
  try {
    mkdirSync(join(staleRoot, '.ai'), { recursive: true });
    mkdirSync(join(staleRoot, 'changelog.d'), { recursive: true });
    writeFileSync(join(staleRoot, 'package.json'), JSON.stringify({ version: '0.2.0' }));
    writeFileSync(join(staleRoot, 'changelog.d', 'CONSUMED_THROUGH'), '0.2.0\n');
    writeFileSync(join(staleRoot, 'changelog.d', '0.2.0.md'), '# consumed but retained\n');
    writeFileSync(
      join(staleRoot, '.ai', 'gates.toml'),
      '[[gates]]\nid = "release-fragment-current"\nkind = "declared"\nengine = "changelog-freshness"\ntable = "release/release.toml"\n',
    );
    const [stale] = runGates(staleRoot);
    assert.equal(stale.status, 'fail');
    assert.equal(stale.examined, 2, 'the production path must examine the boundary and equal fragment');
    assert.match(stale.findings[0].message, /already-consumed|consumed-through/i);

    mkdirSync(join(malformedRoot, '.ai'), { recursive: true });
    mkdirSync(join(malformedRoot, 'changelog.d'), { recursive: true });
    writeFileSync(join(malformedRoot, 'Directory.Build.props'), '<Project><Version>0.2.0</Version>');
    writeFileSync(join(malformedRoot, 'changelog.d', 'CONSUMED_THROUGH'), '0.2.0\n');
    writeFileSync(
      join(malformedRoot, '.ai', 'gates.toml'),
      '[[gates]]\nid = "release-fragment-current"\nkind = "declared"\nengine = "changelog-freshness"\ntable = "release/release.toml"\n',
    );
    const [malformed] = runGates(malformedRoot);
    assert.equal(malformed.status, 'fail', 'malformed XML cannot supply the production freshness version');
    assert.ok(malformed.findings.some((finding) => /invalid XML|unclosed tag/i.test(finding.message)));

    mkdirSync(join(ejectRoot, '.ai'), { recursive: true });
    writeFileSync(
      join(ejectRoot, '.ai', 'gates.toml'),
      '[[gates]]\nid = "release-fragment-current"\nkind = "declared"\nengine = "changelog-freshness"\ntable = "release/release.toml"\n',
    );
    eject(ejectRoot, loadAllModules(resolve('modules')), false, '2026-09-06');
    // WI-077: the runner is the shipped bundle, not a copy of loose sources. It
    // must resolve nothing outside Node itself, and the frozen table it runs is
    // the substituted section the production runner selected.
    const runner = readFileSync(join(ejectRoot, '.rungs', 'run-gate.mjs'), 'utf8');
    assert.doesNotMatch(runner, /from '\.\/[a-z-]+\.ts'/, 'the bundle leaves no relative source import to resolve');
    assert.deepEqual(
      [...runner.matchAll(/^import .* from "([^"]+)";$/gm)].map((m) => m[1]).filter((spec) => !spec.startsWith('node:')),
      [],
      'every remaining import is a Node builtin',
    );
    assert.ok(existsSync(join(ejectRoot, '.rungs', 'tables', 'release-release.json')));
    const frozen = JSON.parse(readFileSync(join(ejectRoot, '.rungs', 'tables', 'release-release.json'), 'utf8'));
    assert.ok(Array.isArray(frozen.changelog_freshness), 'the frozen table keeps the section the selector needs');
    assert.match(readFileSync(join(ejectRoot, '.ai', 'gates.toml'), 'utf8'), /command = "node \.rungs\/run-gate\.mjs release-fragment-current"/);
  } finally {
    rmSync(staleRoot, { recursive: true, force: true });
    rmSync(malformedRoot, { recursive: true, force: true });
    rmSync(ejectRoot, { recursive: true, force: true });
  }
});

test('changelog freshness rejects invalid shared version-source descriptors', () => {
  const root = mkdtempSync(join(tmpdir(), 'rungs-release-descriptor-'));
  try {
    mkdirSync(join(root, 'changelog.d'), { recursive: true });
    writeFileSync(join(root, 'package.json'), JSON.stringify({ version: '0.2.0' }));
    writeFileSync(join(root, 'changelog.d', 'CONSUMED_THROUGH'), '0.2.0\n');
    const files = ['package.json', 'changelog.d/CONSUMED_THROUGH'];
    const base = {
      fragments: ['changelog.d/*.md'],
      consumed_through: 'changelog.d/CONSUMED_THROUGH',
    };

    const both = changelogFreshness(
      { ...base, versions: [{ file: 'package.json', path: 'version', xpath: '//Version' }] },
      root,
      files,
    );
    assert.ok(both.findings.some((finding) => /both `path` and `xpath`/.test(finding.message)));

    const neither = changelogFreshness(
      { ...base, versions: [{ file: 'package.json' }] },
      root,
      files,
    );
    assert.ok(neither.findings.some((finding) => /neither `path` nor `xpath`/.test(finding.message)));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the release consumption marker installs, upgrades red, and remains consumer-owned', () => {
  const installRoot = mkdtempSync(join(tmpdir(), 'rungs-release-marker-install-'));
  const upgradeRoot = mkdtempSync(join(tmpdir(), 'rungs-release-marker-upgrade-'));
  try {
    const modules = loadAllModules(resolve('modules'));
    const release = modules.find((mod) => mod.name === 'release');
    assert.ok(release);

    const installParams = resolveParams(
      modules,
      { release: { changelog_dir: 'release-notes' } },
      installRoot,
    );
    const emitted = emittedFiles(release, installParams);
    assert.equal(emitted.get('release-notes/CONSUMED_THROUGH'), 'UNINITIALIZED\n');

    const actions = addModule(release, installRoot, installParams);
    const marker = join(installRoot, 'release-notes', 'CONSUMED_THROUGH');
    assert.equal(readFileSync(marker, 'utf8'), 'UNINITIALIZED\n');
    assert.ok(actions.some((action) => action.disposition === 'create' && action.target === 'release-notes/CONSUMED_THROUGH'));

    writeFileSync(marker, 'none\n');
    const repeated = addModule(release, installRoot, installParams);
    assert.ok(repeated.some((action) => action.disposition === 'skip-exists' && action.target === 'release-notes/CONSUMED_THROUGH'));
    assert.equal(readFileSync(marker, 'utf8'), 'none\n', 'install never overwrites an existing boundary');

    mkdirSync(join(upgradeRoot, '.ai'), { recursive: true });
    writeFileSync(join(upgradeRoot, 'package.json'), JSON.stringify({ name: 'consumer', version: '0.3.1' }));
    writeFileSync(join(upgradeRoot, '.ai', 'gates.toml'), '[runner]\ntiers = ["fast"]\n');
    writeFileSync(
      join(upgradeRoot, '.ai', 'rungs.toml'),
      [
        '[repo]',
        'harnesses = ["claude"]',
        '',
        '[modules.release]',
        'version = "1.4.0"',
        'state = "managed"',
        'params = { changelog_dir = "release-notes" }',
        '',
      ].join('\n'),
    );

    const oldRecord = readRecord(upgradeRoot);
    assert.ok(oldRecord);
    const planned = planUpgrade(upgradeRoot, [release], oldRecord);
    const missing = planned[0].files.find((file) => file.rel === 'release-notes/CONSUMED_THROUGH');
    assert.equal(missing?.state, 'missing');

    applyUpgrade(upgradeRoot, [release], oldRecord, planned);
    const upgradedMarker = join(upgradeRoot, 'release-notes', 'CONSUMED_THROUGH');
    assert.equal(readFileSync(upgradedMarker, 'utf8'), 'UNINITIALIZED\n');
    const uninitialized = runGates(
      upgradeRoot,
      undefined,
      () => Date.now(),
      new Set(['release-fragment-current']),
    )[0];
    assert.equal(uninitialized.status, 'fail', 'upgrade stays red until its history is initialized');
    assert.match(uninitialized.findings[0].message, /UNINITIALIZED/);

    writeFileSync(upgradedMarker, '0.3.1\n');
    const upgradedRecord = readRecord(upgradeRoot);
    assert.ok(upgradedRecord);
    const afterEdit = planUpgrade(upgradeRoot, [release], upgradedRecord);
    const diverged = afterEdit[0].files.find((file) => file.rel === 'release-notes/CONSUMED_THROUGH');
    assert.equal(diverged?.state, 'diverged');
    applyUpgrade(upgradeRoot, [release], upgradedRecord, afterEdit);
    assert.equal(readFileSync(upgradedMarker, 'utf8'), '0.3.1\n', 'later upgrades preserve the consumer-owned value');

    const reconciled = runGates(
      upgradeRoot,
      undefined,
      () => Date.now(),
      new Set(['release-fragment-current']),
    )[0];
    assert.equal(reconciled.status, 'pass');
  } finally {
    rmSync(installRoot, { recursive: true, force: true });
    rmSync(upgradeRoot, { recursive: true, force: true });
  }
});

/**
 * WI-043. ADR-0004 state 5 says `add` prints the comparison and stops. A
 * refusal has to travel *up* the dependency edges: `audit → findings → backlog`
 * is a declared chain precisely because one repo ran a good audit prompt 268
 * times into documents with no register to close them. Installing `audit` while
 * refusing `backlog` would rebuild that incident through the installer.
 */
test('a paradigm refusal propagates to every module that depends on it', () => {
  const mods = [
    { name: 'instructions', requires: [] },
    { name: 'backlog', requires: ['instructions'] },
    { name: 'findings', requires: ['backlog'] },
    { name: 'audit', requires: ['findings'] },
    { name: 'adr', requires: ['instructions'] },
  ];

  const blocked = blockedByParadigm(mods, new Set(['backlog']));

  assert.equal(blocked.get('backlog'), 'backlog', 'the matching module names itself as the cause');
  assert.equal(blocked.get('findings'), 'backlog', 'a direct dependent is blocked, and by whom');
  assert.equal(blocked.get('audit'), 'backlog', 'a transitive dependent too');
  assert.ok(!blocked.has('adr'), 'an unrelated module is untouched');
  assert.ok(!blocked.has('instructions'), 'a dependency of the blocked module is not itself blocked');
});

/**
 * F-038. `[conflicts]` was parsed into the manifest and read by nothing, so a
 * module declaring an incompatibility installed in silence.
 *
 * The asymmetric case is the one that matters and the one a symmetric-looking
 * implementation gets wrong: only the *newer* module can name the older one. A
 * module authored outside this package declares `conflicts = ["backlog"]`;
 * `backlog` will never declare it back, and requiring both would make the field
 * useless for the only case it exists for.
 */
test('a declared conflict blocks in both directions and propagates to dependents', () => {
  const all = [
    { name: 'instructions', requires: [], conflicts: [] },
    { name: 'backlog', requires: ['instructions'], conflicts: [] },
    { name: 'findings', requires: ['backlog'], conflicts: [] },
    { name: 'adr', requires: ['instructions'], conflicts: [] },
    { name: 'gh-issues', requires: ['instructions'], conflicts: ['backlog'] },
  ];
  const order = (...names) => all.filter((m) => names.includes(m.name));

  // The declaring side: `add gh-issues` on a repo that already has `backlog`.
  const forward = blockedByConflict(order('instructions', 'gh-issues'), new Set(['backlog', 'instructions', 'gh-issues']), all);
  assert.deepEqual(forward.get('gh-issues'), { cause: 'gh-issues', with: 'backlog' });
  assert.ok(!forward.has('instructions'), 'a shared dependency is not blocked');

  // The declared-about side: `add backlog` on a repo that already has the
  // module which names it. Nothing in `backlog` mentions the conflict.
  const reverse = blockedByConflict(order('instructions', 'backlog', 'findings'), new Set(['gh-issues', 'instructions', 'backlog', 'findings']), all);
  assert.deepEqual(reverse.get('backlog'), { cause: 'backlog', with: 'gh-issues' }, 'the undeclaring side is blocked too');
  assert.deepEqual(reverse.get('findings'), { cause: 'backlog', with: 'gh-issues' }, 'and so is its dependent, naming the cause');

  // Both requested at once: they cannot arrive together either.
  const together = blockedByConflict(order('instructions', 'backlog', 'gh-issues'), new Set(['instructions', 'backlog', 'gh-issues']), all);
  assert.ok(together.has('backlog') && together.has('gh-issues'), 'a conflict inside one install set is still a conflict');

  // And the negative direction: no partner present, nothing blocked.
  const clean = blockedByConflict(order('instructions', 'backlog', 'adr'), new Set(['instructions', 'backlog', 'adr']), all);
  assert.equal(clean.size, 0, 'a repo without the conflicting module installs normally');
});

/**
 * F-037. The provenance schema had one shape and it asserted extraction, so a
 * module authored outside this package could only get past the validator by
 * writing prose into `sources`, `patterns` and `incident`. Nothing then
 * distinguished an honest "none" from an invented incident.
 *
 * Both directions matter here: `designed` must load, and a designed module that
 * *also* claims an incident must not — half a claim is the failure mode.
 */
test('provenance declares extracted or designed, and a designed module cannot half-claim', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rungs-prov-'));
  const write = (toml) => {
    writeFileSync(join(dir, 'module.toml'), toml);
    return () => loadManifest(dir);
  };
  const head = '[module]\nname = "demo"\nversion = "1.0.0"\nrung = 1\n\n';

  const designed = write(`${head}[provenance]\nkind = "designed"\nrationale = "I wanted it. Nobody has run this yet."\n`)();
  assert.equal(designed.provenance.kind, 'designed');

  assert.throws(write(`${head}[provenance]\nkind = "designed"\n`), /rationale is required/, 'a designed module must say why it exists');
  assert.throws(
    write(`${head}[provenance]\nkind = "designed"\nrationale = "mine"\nincident = "hexguard ran an audit 268 times"\n`),
    /incident belongs to an extracted module/,
    'a designed module may not borrow an incident',
  );
  assert.throws(
    write(`${head}[provenance]\nkind = "designed"\nrationale = "mine"\nsources = ["rift-forge"]\n`),
    /sources belongs to an extracted module/,
    'nor name sources, which read as a repo that paid for it',
  );
  assert.throws(write(`${head}[provenance]\nkind = "borrowed"\nrationale = "x"\n`), /must be 'extracted' or 'designed'/);

  // The default is unchanged, which is what keeps fifteen manifests untouched.
  const extracted = write(`${head}[provenance]\nsources = ["rift-forge"]\npatterns = ["x"]\nincident = "it happened"\n`)();
  assert.equal(extracted.provenance.kind, 'extracted', 'an absent kind is extracted');
  assert.throws(write(`${head}[provenance]\npatterns = ["x"]\nincident = "it happened"\n`), /sources is required/);

  rmSync(dir, { recursive: true, force: true });
});

/**
 * WI-042. `path/file.ts:387` is the code-reference form CLAUDE.md mandates, and
 * `link-integrity` resolved it literally — 1,794 false findings on rift-forge,
 * 46.6% of that repo's link findings, every one a file that was exactly there.
 *
 * The strip must be monotone: it may only ever remove findings. A missing file
 * with a line number is still a missing file.
 */
test('link-integrity resolves a :line code reference but still reports a missing target', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rungs-links-'));
  writeFileSync(join(dir, 'forge-store.ts'), 'export const x = 1;\n');
  writeFileSync(
    join(dir, 'doc.md'),
    [
      'Built in [the store](./forge-store.ts:222).',
      'Also [with a column](./forge-store.ts:222:14).',
      'And [gone](./no-such-file.ts:222).',
      'And [plainly gone](./no-such-file.ts).',
    ].join('\n'),
  );

  const { findings } = linkIntegrity({ scan: ['**/*.md'] }, dir, ['doc.md']);
  const broken = findings.map((f) => f.message);

  assert.equal(broken.length, 2, 'only the two genuinely missing targets are reported');
  assert.ok(broken.some((m) => m.includes('no-such-file.ts:222')), 'a missing file with a line number still fails');
  assert.ok(broken.some((m) => m.endsWith('no-such-file.ts')), 'a missing file without one still fails');
  assert.ok(!broken.some((m) => m.includes('forge-store')), 'an existing file with a line number is not a broken link');
});

/**
 * The hook exists because CLAUDE.md's shell rule was read and broken anyway
 * (2026-08-16, WI-038): `python - <<'PY'` against an interpreter this machine
 * does not have left `src/explain.ts` as 8,486 NUL bytes. A guard nobody tests
 * is a guard that silently stops matching, which is the failure it was added to
 * prevent, one level up.
 *
 * The allow-cases are not decoration — every one is a command actually used in
 * the session that added the hook. A guard that blocks the work is removed.
 */
test('the shell hook blocks interpreter heredocs and multi-line -e, and nothing else', () => {
  const hook = resolve(import.meta.dirname, '..', '.claude', 'hooks', 'no-inline-interpreter-scripts.mjs');
  const verdict = (command) => {
    const r = spawnSync(process.execPath, [hook], {
      input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }),
      encoding: 'utf8',
    });
    return r.status === 2 ? 'blocked' : 'allowed';
  };

  assert.equal(verdict("python - <<'PY'\nimport io\nPY"), 'blocked', 'the exact command that corrupted a source file');
  assert.equal(verdict('node -e "\nconst a = 1;\n"'), 'blocked');
  assert.equal(verdict("perl -0777 -pe 's/a/b/' docs/x.md"), 'allowed', 'a one-line re-derivation is rule 1 compliant');
  assert.equal(verdict("git commit -F- <<'EOF'\nmsg\nEOF"), 'allowed', 'a heredoc that feeds no interpreter');
  assert.equal(verdict('node src/cli.ts check'), 'allowed');
});

// WI-062 / F-026. These four commands were documented for weeks without existing, so the tests
// assert the guarantees ADR-0009 makes rather than that the happy path prints something: verify
// before you advance, refuse rather than destroy, and never leave the integration branch moved by
// a merge nobody gated.
function loopRepo(refFormat) {
  const dir = mkdtempSync(join(tmpdir(), 'rungs-loop-'));
  const g = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'pipe', encoding: 'utf8' }).trim();
  try {
    g('init', '-q', '-b', 'main', ...(refFormat ? [`--ref-format=${refFormat}`] : []), '.');
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
  g('config', 'user.email', 't@t');
  g('config', 'user.name', 't');
  writeFileSync(join(dir, 'a.txt'), 'base\n');
  g('add', '-A');
  g('commit', '-qm', 'init');
  return { dir, g };
}

test('ref-format detection falls back only for Git versions predating the query', () => {
  assert.equal(parseGitRefFormatOutput(undefined), 'files', 'a failed query is an old files-only Git');
  assert.equal(
    parseGitRefFormatOutput('--show-ref-format'),
    'files',
    'old rev-parse can echo the unknown option and still exit zero',
  );
  assert.equal(parseGitRefFormatOutput('files'), 'files');
  assert.equal(parseGitRefFormatOutput('reftable'), 'reftable');
  assert.throws(
    () => parseGitRefFormatOutput('future-format'),
    /unsupported Git ref format 'future-format'/,
    'a genuinely unknown declared backend still fails closed',
  );
});

function gitText(dir, ...args) {
  return execFileSync('git', args, { cwd: dir, stdio: 'pipe', encoding: 'utf8' }).trim();
}

function landLockPath(dir) {
  return resolve(dir, gitText(dir, 'rev-parse', '--git-common-dir'), 'rungs-land.lock');
}

function configureConcurrency(dir, params) {
  mkdirSync(join(dir, '.ai'), { recursive: true });
  const values = Object.entries(params).map(([name, value]) => `${name} = ${JSON.stringify(value)}`).join(', ');
  writeFileSync(
    join(dir, '.ai', 'rungs.toml'),
    `[repo]\nharnesses = ["agents-md"]\n\n[modules.concurrency]\nversion = "1.0.0"\nstate = "managed"\nparams = { ${values} }\n`,
  );
}

function configureIntegration(dir, integration) {
  configureConcurrency(dir, { integration_branch: integration });
}

function worktreeSnapshot(dir, files) {
  const gitDir = resolve(dir, gitText(dir, 'rev-parse', '--git-dir'));
  return {
    status: execFileSync('git', ['--no-optional-locks', 'status', '--porcelain=v1', '-z', '--untracked-files=all'], {
      cwd: dir,
      stdio: 'pipe',
    }),
    refs: execFileSync('git', ['show-ref', '--head'], { cwd: dir, stdio: 'pipe' }),
    head: readFileSync(join(gitDir, 'HEAD')),
    index: readFileSync(join(gitDir, 'index')),
    files: Object.fromEntries(files.map((file) => [file, readFileSync(join(dir, file))])),
  };
}

function withoutSharedRefs(snapshot) {
  const { refs: _refs, ...local } = snapshot;
  return local;
}

function unresolvedWorktreeSnapshot(dir, files) {
  const gitDir = resolve(dir, gitText(dir, 'rev-parse', '--git-dir'));
  const status = spawnSync('git', ['--no-optional-locks', 'status', '--porcelain=v1', '-z', '--untracked-files=all'], {
    cwd: dir,
  });
  return {
    status: status.status,
    stdout: status.stdout,
    stderr: status.stderr,
    head: readFileSync(join(gitDir, 'HEAD')),
    index: readFileSync(join(gitDir, 'index')),
    files: Object.fromEntries(files.map((file) => [file, readFileSync(join(dir, file))])),
  };
}

function parkedRef(result) {
  const match = result.lines.join('\n').match(/parked on '([^']+)'/);
  assert.ok(match, `expected a reported parked ref, got:\n${result.lines.join('\n')}`);
  return match[1];
}

test('command gate failures retain stable normalized diagnostics and exit status', () => {
  const roots = [
    mkdtempSync(join(tmpdir(), 'rungs-command-diagnostic-a-')),
    mkdtempSync(join(tmpdir(), 'rungs-command-diagnostic-b-')),
  ];
  try {
    const runs = roots.map((root) => {
      mkdirSync(join(root, '.ai'), { recursive: true });
      writeFileSync(
        join(root, '.ai', 'gates.toml'),
        [
          '[[gates]]',
          'id = "diagnostic"',
          'kind = "command"',
          'tier = "fast"',
          'command = "node fail.mjs"',
          '',
        ].join('\n'),
      );
      writeFileSync(
        join(root, 'fail.mjs'),
        'process.stderr.write("first " + process.cwd() + "\\r\\nsecond detail\\r\\n"); process.exit(7);\n',
      );
      return runGates(root)[0];
    });

    for (const [index, run] of runs.entries()) {
      assert.equal(run.status, 'fail');
      assert.match(run.findings[0].message, /command exited with status 7/);
      assert.match(run.findings[0].message, /first <repo>/);
      assert.match(run.findings[0].message, /second detail/);
      assert.doesNotMatch(run.findings[0].message, /\r/);
      assert.equal(
        run.findings[0].message.includes(realpathSync.native(roots[index])),
        false,
        'a physical root alias such as macOS /private/var is normalized in full',
      );
      assert.ok(run.findings[0].identity, 'land receives a comparison identity separate from display text');
    }
    assert.equal(runs[0].findings[0].identity, runs[1].findings[0].identity, 'root paths do not destabilize identity');
  } finally {
    for (const root of roots) rmSync(root, { recursive: true, force: true });
  }
});

test('docs command claims read the dependency-free authority that renders help', () => {
  const checker = readFileSync(resolve('scripts/check-doc-claims.mjs'), 'utf8');
  const moduleChecker = readFileSync(resolve('scripts/check-module-commands.mjs'), 'utf8');
  const authority = readFileSync(resolve('src/help.ts'), 'utf8');
  const cli = readFileSync(resolve('src/cli.ts'), 'utf8');
  assert.match(checker, /import \{ COMMANDS \} from '\.\.\/src\/help\.ts'/);
  assert.match(checker, /COMMANDS\.map\(\(\[usage\]\) => usage\.split\(' '\)\[0\]\)/);
  assert.doesNotMatch(checker, /child_process|src\/cli\.ts/);
  assert.doesNotMatch(authority, /^\s*import\s/m, 'the help authority remains runnable without installed packages');
  assert.match(cli, /import \{ COMMANDS, FLAGS \} from '\.\/help\.ts'/);
  assert.match(cli, /COMMANDS\.map\(\(\[u\]\) => u\.length\)/, 'renderHelp consumes the counted authority');
  assert.match(moduleChecker, /import \{ COMMANDS, FLAGS \} from '\.\.\/src\/help\.ts'/);
  assert.match(moduleChecker, /helpCommands = new Set\(COMMANDS\.map/);
  assert.match(moduleChecker, /COMMANDS omits dispatched command/);
  assert.match(moduleChecker, /COMMANDS claims/);
  assert.match(moduleChecker, /for \(const \[entry\] of FLAGS\)/, 'module command validation consumes the flag authority');
  assert.ok(COMMANDS.length > 0, 'the help authority is structurally present');
  const names = COMMANDS.map(([usage]) => usage.split(' ')[0]);
  assert.equal(new Set(names).size, names.length, 'each rendered top-level command is counted once');
});

/**
 * F-062 / WI-097. `design-sync` named `rungs design pull` as the producer of
 * its mirror in a `generated_by` value, no such command existed, and the
 * module-commands gate read only `command` keys. It now reads that key too.
 */
test('module-commands-exist reads generated_by values as command claims', () => {
  const root = resolve(import.meta.dirname, '..');
  const copy = mkdtempSync(join(tmpdir(), 'rungs-module-commands-'));
  const gate = () => spawnSync(process.execPath, [join(copy, 'scripts', 'check-module-commands.mjs')], { cwd: copy, encoding: 'utf8' });
  try {
    mkdirSync(join(copy, 'scripts'));
    mkdirSync(join(copy, 'src'));
    mkdirSync(join(copy, 'modules', 'x', 'gates'), { recursive: true });
    writeFileSync(join(copy, 'scripts', 'check-module-commands.mjs'), readFileSync(join(root, 'scripts', 'check-module-commands.mjs'), 'utf8'));
    writeFileSync(join(copy, 'src', 'help.ts'), readFileSync(join(root, 'src', 'help.ts'), 'utf8'));
    // The dispatch the script derives its command set from: the real switch's case lines only.
    const cases = [...readFileSync(join(root, 'src', 'cli.ts'), 'utf8').matchAll(/^\s{2}case '[a-z-]+':.*$/gm)].map((m) => m[0]);
    writeFileSync(join(copy, 'src', 'cli.ts'), `${cases.join('\n')}\n`);

    writeFileSync(join(copy, 'modules', 'x', 'gates', 'x.toml'), '[[render_freshness]]\nid = "m"\ngenerated_by = "node .ai/rungs.mjs render"\n');
    const honest = gate();
    assert.equal(honest.status, 0, honest.stdout + honest.stderr);

    writeFileSync(join(copy, 'modules', 'x', 'gates', 'x.toml'), '[[render_freshness]]\nid = "m"\ngenerated_by = "rungs design pull"\n');
    const phantom = gate();
    assert.equal(phantom.status, 1, 'a generated_by naming a command the CLI does not dispatch fails the gate');
    assert.match(phantom.stderr, /modules\/x\/gates\/x\.toml:3: `rungs design` is not a command the CLI dispatches/);
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
});

/**
 * F-058 / WI-098. An interrupted `init`/`add` used to leave its written files
 * with no record, and a retry adopted them as the user's — kept, unhashed,
 * invisible to `upgrade` forever. The install now journals before writing,
 * writes atomically, and a retry finishes what the journal says it started.
 */
test('an interrupted install is journaled, reported by doctor, refused for other modules, and completed by a retry that keeps ownership', () => {
  const root = resolve(import.meta.dirname, '..');
  const dir = mkdtempSync(join(tmpdir(), 'rungs-interrupted-'));
  const fresh = mkdtempSync(join(tmpdir(), 'rungs-interrupted-dry-'));
  const cli = (args, extraEnv = {}) => spawnSync(process.execPath, [join(root, 'src', 'cli.ts'), ...args], { encoding: 'utf8', env: { ...process.env, RUNGS_DATE: '2026-09-06', ...extraEnv } });
  const plain = (r) => (r.stdout + r.stderr).replace(/\x1b\[[0-9;]*m/g, '');
  const journalPath = join(dir, '.ai', 'rungs-install.journal.json');
  const recordPath = join(dir, '.ai', 'rungs.toml');
  const walkAll = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkAll(join(d, e.name)) : [join(d, e.name)]));
  try {
    // A fault on a backlog file, so instructions and gates have already written when it fires.
    const interrupted = cli(['init', dir, 'tracked'], { RUNGS_FAULT_INJECT_WRITE: 'docs/backlog/README.md' });
    assert.equal(interrupted.status, 1, plain(interrupted));
    assert.match(plain(interrupted), /interrupted while writing backlog: injected write failure/);
    assert.match(plain(interrupted), /no install record was saved/);
    assert.ok(existsSync(journalPath), 'the journal survives the interruption');
    assert.equal(existsSync(recordPath), false, 'no record is written for a half-finished install');
    assert.ok(existsSync(join(dir, '.ai', 'rungs.mjs')), 'files written before the fault remain');
    assert.deepEqual(walkAll(dir).filter((f) => f.endsWith('.rungs-tmp')), [], 'no temporary file is left behind');
    const journal = JSON.parse(readFileSync(journalPath, 'utf8'));
    assert.equal(journal.files['.ai/rungs.mjs'], 'create');
    assert.equal(journal.files['docs/backlog/README.md'], 'create');
    assert.ok(journal.modules.includes('instructions') && journal.modules.includes('backlog'));

    const doctor = cli(['doctor', dir]);
    assert.equal(doctor.status, 0, plain(doctor));
    assert.match(plain(doctor), /Interrupted install — started 2026-09-06: instructions, gates, backlog/);
    assert.match(plain(doctor), /Complete it: rungs add instructions gates backlog/);

    const other = cli(['add', 'ci', '--into', dir]);
    assert.equal(other.status, 1, plain(other));
    assert.match(plain(other), /refused: an install was interrupted on 2026-09-06 and is not finished/);
    assert.match(plain(other), /this run does not include backlog, findings, adr, session/, 'ci pulls in instructions and gates, not the rest');
    assert.equal(existsSync(recordPath), false, 'the refused run wrote nothing');

    const dry = cli(['init', fresh, 'tracked', '--dry-run']);
    assert.equal(dry.status, 0, plain(dry));
    assert.equal(existsSync(join(fresh, '.ai', 'rungs-install.journal.json')), false, 'a dry run writes no journal');

    const completed = cli(['init', dir, 'tracked']);
    assert.equal(completed.status, 0, plain(completed));
    assert.match(plain(completed), /resuming the install interrupted on 2026-09-06/);
    assert.match(plain(completed), /rewritten — created by the interrupted install|create/);
    assert.equal(existsSync(journalPath), false, 'the journal is cleared once the record is saved');
    const record = readFileSync(recordPath, 'utf8');
    assert.match(record, /^"\.ai\/rungs\.mjs" = "[0-9a-f]+"$/m, 'a file the interrupted run created is hashed as ours');
    assert.doesNotMatch(record, /files = \[[^\]]*"\.ai\/rungs\.mjs"/, 'and is not listed as kept');
    assert.match(record, /^"docs\/backlog\/README\.md" = "[0-9a-f]+"$/m);
    assert.deepEqual(walkAll(dir).filter((f) => f.endsWith('.rungs-tmp')), []);

    const healthy = cli(['doctor', dir]);
    assert.equal(healthy.status, 0, plain(healthy));
    assert.doesNotMatch(plain(healthy), /Interrupted install/);
    for (const name of ['instructions', 'gates', 'backlog']) assert.match(plain(healthy), new RegExp(`^\\s+${name}\\s+ours`, 'm'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(fresh, { recursive: true, force: true });
  }
});

const introducedFailure = (_dir, only) =>
  only
    ? { pass: 1, failing: [] }
    : { pass: 0, failing: [{ id: 'new-gate', findings: ['new failure'] }] };

test('session start states a fallback to the tip instead of silently cutting from an unverified merge', () => {
  const { dir, g } = loopRepo();
  try {
    const first = sessionStart(dir, 'feature/one', join(dir, '..', `wt-${basename(dir)}-1`), true);
    assert.ok(first.ok);
    assert.match(first.lines.join('\n'), /no green\/main ref yet/, 'the fallback must be stated');
    assert.match(first.lines.join('\n'), /has not been verified/);

    // With a green ref present it cuts from that, and says which.
    g('update-ref', 'refs/heads/green/main', 'main');
    const second = sessionStart(dir, 'feature/two', join(dir, '..', `wt-${basename(dir)}-2`), true);
    assert.match(second.lines.join('\n'), /base green\/main/);
    assert.doesNotMatch(second.lines.join('\n'), /has not been verified/);

    // It refuses a branch that exists rather than moving it.
    g('branch', 'feature/taken');
    assert.equal(sessionStart(dir, 'feature/taken', join(dir, '..', 'nope'), true).ok, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land refuses a clean integration holder before the runner, lock, refs, index or files change', () => {
  const { dir, g } = loopRepo();
  try {
    g('switch', '-q', '-c', 'feature/clean');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'work');
    g('switch', '-q', 'main');
    g('update-ref', 'refs/heads/green/main', 'main');
    g('update-ref', 'refs/heads/integ/feature/clean', 'feature/clean');

    const lp = landLockPath(dir);
    const lock = 'existing coordination artifact\n';
    writeFileSync(lp, lock);
    const before = worktreeSnapshot(dir, ['a.txt']);
    let runnerCalls = 0;

    const result = land(dir, 'feature/clean', () => {
      runnerCalls++;
      return { pass: 1, failing: [] };
    });
    const after = worktreeSnapshot(dir, ['a.txt']);
    const holder = gitText(dir, 'rev-parse', '--show-toplevel');
    const output = result.lines.join('\n');

    assert.equal(result.ok, false);
    assert.match(output, /'main' is checked out/);
    assert.ok(output.includes(`  ${holder}`), 'the refusal names the exact holding worktree');
    assert.match(output, /Switch each listed worktree|detach it/);
    assert.equal(runnerCalls, 0, 'the gate runner is unreachable');
    assert.deepEqual(after, before, 'HEAD, index, files, status and every ref remain byte-identical');
    assert.equal(after.status.length, 0, 'no staged reversion is created');
    assert.equal(readFileSync(lp, 'utf8'), lock, 'even a pre-existing land lock is untouched');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land refuses a dirty integration holder without hiding staged, unstaged or untracked work', () => {
  const { dir, g } = loopRepo();
  try {
    g('switch', '-q', '-c', 'feature/dirty');
    writeFileSync(join(dir, 'branch.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'work');
    g('switch', '-q', 'main');

    writeFileSync(join(dir, 'staged.txt'), 'staged work\n');
    g('add', 'staged.txt');
    writeFileSync(join(dir, 'a.txt'), 'unstaged work\n');
    writeFileSync(join(dir, 'untracked.txt'), 'untracked work\n');
    const lp = landLockPath(dir);
    const before = worktreeSnapshot(dir, ['a.txt', 'staged.txt', 'untracked.txt']);
    const beforeStatus = before.status.toString('utf8');
    assert.match(beforeStatus, / M a\.txt\0/);
    assert.match(beforeStatus, /A  staged\.txt\0/);
    assert.match(beforeStatus, /\?\? untracked\.txt\0/);
    let runnerCalls = 0;

    const result = land(dir, 'feature/dirty', () => {
      runnerCalls++;
      return { pass: 1, failing: [] };
    });
    const after = worktreeSnapshot(dir, ['a.txt', 'staged.txt', 'untracked.txt']);
    const holder = gitText(dir, 'rev-parse', '--show-toplevel');
    const output = result.lines.join('\n');

    assert.equal(result.ok, false);
    assert.ok(output.includes(`  ${holder}`), 'the refusal names the dirty holder');
    assert.match(output, /Switch each listed worktree|detach it/);
    assert.equal(runnerCalls, 0);
    assert.deepEqual(after, before, 'dirty HEAD, index, file bytes, status and refs are all unchanged');
    assert.equal(existsSync(lp), false, 'refusal creates no land lock');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land invoked elsewhere refuses a linked integration holder and preserves both worktrees', () => {
  const { dir, g } = loopRepo();
  const holder = join(dirname(dir), `${basename(dir)}-linked${process.platform === 'win32' ? ' holder' : '\nholder'}`);
  const secondHolder = join(dirname(dir), `${basename(dir)}-second holder`);
  try {
    g('switch', '-q', '-c', 'feature/linked');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'work');
    g('switch', '--detach', '-q', 'main');
    g('worktree', 'add', '-q', holder, 'main');
    g('worktree', 'add', '--force', '-q', secondHolder, 'main');

    const lp = landLockPath(dir);
    const lock = 'linked-holder sentinel\n';
    writeFileSync(lp, lock);
    const invokingBefore = worktreeSnapshot(dir, ['a.txt']);
    const holderBefore = worktreeSnapshot(holder, ['a.txt']);
    const secondHolderBefore = worktreeSnapshot(secondHolder, ['a.txt']);
    const reportedHolder = gitText(holder, 'rev-parse', '--show-toplevel');
    const reportedSecondHolder = gitText(secondHolder, 'rev-parse', '--show-toplevel');
    let runnerCalls = 0;

    const result = land(dir, 'feature/linked', () => {
      runnerCalls++;
      return { pass: 1, failing: [] };
    });
    const output = result.lines.join('\n');

    assert.equal(result.ok, false);
    assert.ok(output.includes(`  ${reportedHolder}`), 'NUL-delimited parsing preserves the exact linked path');
    assert.ok(output.includes(`  ${reportedSecondHolder}`), 'every worktree holding the integration branch is named');
    assert.match(output, /Switch each listed worktree|detach it/);
    assert.equal(runnerCalls, 0);
    assert.deepEqual(worktreeSnapshot(dir, ['a.txt']), invokingBefore, 'the invoking worktree is untouched');
    assert.deepEqual(worktreeSnapshot(holder, ['a.txt']), holderBefore, 'the linked holder is untouched');
    assert.deepEqual(worktreeSnapshot(secondHolder, ['a.txt']), secondHolderBefore, 'the second holder is untouched');
    assert.equal(readFileSync(lp, 'utf8'), lock, 'the shared land lock is untouched');
  } finally {
    try {
      g('worktree', 'remove', '--force', secondHolder);
      g('worktree', 'remove', '--force', holder);
    } catch {
      rmSync(secondHolder, { recursive: true, force: true });
      rmSync(holder, { recursive: true, force: true });
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land revalidates integration holders after gates, parks the merge, and leaves the late holder clean', () => {
  const { dir, g } = loopRepo();
  const holder = join(dirname(dir), `${basename(dir)}-runner holder`);
  try {
    g('switch', '-q', '-c', 'feature/late-holder');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    const branch = g('rev-parse', 'HEAD');
    g('switch', '--detach', '-q', 'main');
    g('update-ref', 'refs/heads/green/main', 'main');

    const integrationBefore = g('rev-parse', 'main');
    const greenBefore = g('rev-parse', 'green/main');
    let holderBefore;
    let verifiedMerge;

    const result = land(dir, 'feature/late-holder', (scratch) => {
      verifiedMerge = gitText(scratch, 'rev-parse', 'HEAD');
      g('worktree', 'add', '-q', holder, 'main');
      holderBefore = worktreeSnapshot(holder, ['a.txt']);
      return { pass: 1, failing: [] };
    });

    assert.equal(result.ok, false);
    assert.match(result.lines.join('\n'), /main.*checked out.*verif|checked out.*main.*verif/i);
    assert.match(result.lines.join('\n'), /parked on 'integ\/feature\/late-holder'/);
    assert.equal(g('rev-parse', 'main'), integrationBefore, 'the held integration ref does not advance');
    assert.equal(g('rev-parse', 'green/main'), greenBefore, 'green does not mark the refused merge');
    assert.equal(g('rev-parse', 'feature/late-holder'), branch, 'the source branch is unchanged');
    assert.equal(g('rev-parse', 'integ/feature/late-holder'), verifiedMerge, 'the verified merge is recoverable');

    const holderAfter = worktreeSnapshot(holder, ['a.txt']);
    const { refs: _beforeRefs, ...holderBeforeLocal } = holderBefore;
    const { refs: _afterRefs, ...holderAfterLocal } = holderAfter;
    assert.deepEqual(holderAfterLocal, holderBeforeLocal, 'holder HEAD, index, status and files stay byte-identical');
    assert.equal(holderAfter.status.length, 0, 'the concurrent checkout remains clean');
    assert.equal(existsSync(landLockPath(dir)), false, 'the land lock is released');
  } finally {
    try {
      g('worktree', 'remove', '--force', holder);
    } catch {
      rmSync(holder, { recursive: true, force: true });
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land revalidates direct integration-ref identity after gates and parks when the runner swaps in a symref', () => {
  const { dir, g } = loopRepo();
  try {
    g('switch', '-q', '-c', 'feature/late-symref');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    const branch = g('rev-parse', 'HEAD');
    g('switch', '--detach', '-q', 'main');
    g('update-ref', 'refs/heads/green/main', 'main');

    const integrationBefore = g('rev-parse', 'main');
    const greenBefore = g('rev-parse', 'green/main');
    let verifiedMerge;
    const result = land(dir, 'feature/late-symref', (scratch) => {
      verifiedMerge = gitText(scratch, 'rev-parse', 'HEAD');
      g('update-ref', 'refs/heads/replacement', integrationBefore);
      g('update-ref', '-d', 'refs/heads/main');
      g('symbolic-ref', 'refs/heads/main', 'refs/heads/replacement');
      return { pass: 1, failing: [] };
    });

    assert.equal(result.ok, false);
    assert.match(result.lines.join('\n'), /identity.*revalidated|symbolic.*main.*replacement/i);
    assert.match(result.lines.join('\n'), /parked on 'integ\/feature\/late-symref'/);
    assert.equal(g('symbolic-ref', 'refs/heads/main'), 'refs/heads/replacement', 'the runner-created symref is not dereferenced or rewritten');
    assert.equal(g('rev-parse', 'refs/heads/replacement'), integrationBefore, 'the symref target is not advanced');
    assert.equal(g('rev-parse', 'green/main'), greenBefore, 'green does not mark the refused merge');
    assert.equal(g('rev-parse', 'feature/late-symref'), branch, 'the source branch is unchanged');
    assert.equal(g('rev-parse', 'integ/feature/late-symref'), verifiedMerge, 'the verified merge is recoverable');
    assert.equal(existsSync(landLockPath(dir)), false, 'the land lock is released');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land rejects a configured integration spelling that is not an exact stored local ref', () => {
  const { dir, g } = loopRepo();
  try {
    configureIntegration(dir, 'MAIN');
    g('add', '.ai/rungs.toml');
    g('commit', '-qm', 'configure integration');
    g('switch', '-q', '-c', 'feature/ref-case');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '-q', 'main');

    const before = worktreeSnapshot(dir, ['a.txt', '.ai/rungs.toml']);
    let runnerCalls = 0;
    const result = land(dir, 'feature/ref-case', () => {
      runnerCalls++;
      return { pass: 1, failing: [] };
    });

    assert.equal(result.ok, false);
    assert.match(result.lines.join('\n'), /MAIN.*exact.*stored|stored.*main.*MAIN|ref spelling|MAIN.*case-aliased.*main/i);
    assert.equal(runnerCalls, 0, 'a non-canonical integration ref never reaches gates');
    assert.deepEqual(worktreeSnapshot(dir, ['a.txt', '.ai/rungs.toml']), before, 'HEAD, index, files, status and refs are unchanged');
    assert.equal(existsSync(landLockPath(dir)), false, 'refusal creates no land lock');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land rejects a symbolic integration ref instead of dereferencing it into the held branch', () => {
  const { dir, g } = loopRepo();
  try {
    configureIntegration(dir, 'alias');
    g('add', '.ai/rungs.toml');
    g('commit', '-qm', 'configure integration');
    g('switch', '-q', '-c', 'feature/ref-alias');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '-q', 'main');
    g('symbolic-ref', 'refs/heads/alias', 'refs/heads/main');

    const before = worktreeSnapshot(dir, ['a.txt', '.ai/rungs.toml']);
    let runnerCalls = 0;
    const result = land(dir, 'feature/ref-alias', () => {
      runnerCalls++;
      return { pass: 1, failing: [] };
    });

    assert.equal(result.ok, false);
    assert.match(result.lines.join('\n'), /symbolic.*alias.*main|direct local branch/i);
    assert.equal(runnerCalls, 0, 'a symbolic integration ref never reaches gates');
    assert.deepEqual(worktreeSnapshot(dir, ['a.txt', '.ai/rungs.toml']), before, 'the target branch and holder stay byte-identical');
    assert.equal(existsSync(landLockPath(dir)), false, 'refusal creates no land lock');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land refuses a checked-out green ref before gates, locks, refs or holder bytes change', () => {
  const { dir, g } = loopRepo();
  const holder = join(dirname(dir), `${basename(dir)}-green holder`);
  try {
    g('switch', '-q', '-c', 'feature/green-holder');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'green/main', 'main');
    g('branch', 'integ/feature/green-holder', 'main');
    g('worktree', 'add', '-q', holder, 'green/main');

    const invokingBefore = worktreeSnapshot(dir, ['a.txt']);
    const holderBefore = worktreeSnapshot(holder, ['a.txt']);
    let runnerCalls = 0;
    const result = land(dir, 'feature/green-holder', () => {
      runnerCalls++;
      return { pass: 1, failing: [] };
    });

    assert.equal(result.ok, false);
    assert.match(result.lines.join('\n'), /green\/main.*checked out/);
    assert.ok(result.lines.join('\n').includes(gitText(holder, 'rev-parse', '--show-toplevel')));
    assert.equal(runnerCalls, 0, 'the gate runner is unreachable');
    assert.deepEqual(worktreeSnapshot(dir, ['a.txt']), invokingBefore, 'the invoking worktree and every ref are unchanged');
    assert.deepEqual(worktreeSnapshot(holder, ['a.txt']), holderBefore, 'the green holder is byte-identical');
    assert.equal(existsSync(landLockPath(dir)), false, 'refusal creates no lock');
  } finally {
    try {
      g('worktree', 'remove', '--force', holder);
    } catch {
      rmSync(holder, { recursive: true, force: true });
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land refuses a missing green ref whose branch name is still held by a dangling worktree', () => {
  const { dir, g } = loopRepo();
  const holder = join(dirname(dir), `${basename(dir)}-dangling green holder`);
  try {
    g('switch', '-q', '-c', 'feature/dangling-green');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'green/main', 'main');
    g('worktree', 'add', '-q', holder, 'green/main');
    g('update-ref', '-d', 'refs/heads/green/main');
    const holderBefore = unresolvedWorktreeSnapshot(holder, ['a.txt']);
    let runnerCalls = 0;

    const result = land(dir, 'feature/dangling-green', () => {
      runnerCalls++;
      return { pass: 1, failing: [] };
    });

    assert.equal(result.ok, false);
    assert.match(result.lines.join('\n'), /green\/main.*checked out/);
    assert.equal(runnerCalls, 0);
    assert.deepEqual(unresolvedWorktreeSnapshot(holder, ['a.txt']), holderBefore);
    assert.notEqual(
      spawnSync('git', ['show-ref', '--verify', '--quiet', 'refs/heads/green/main'], { cwd: dir }).status,
      0,
      'the dangling held branch is not recreated',
    );
    assert.equal(existsSync(landLockPath(dir)), false);
  } finally {
    try {
      g('worktree', 'remove', '--force', holder);
    } catch {
      rmSync(holder, { recursive: true, force: true });
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land refuses a creatable green ref whose case alias is held by a dangling worktree', () => {
  const { dir, g } = loopRepo();
  const holder = join(dirname(dir), `${basename(dir)}-dangling green alias holder`);
  try {
    g('switch', '-q', '-c', 'feature/dangling-green-alias');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'GREEN/main', 'main');
    g('worktree', 'add', '-q', holder, 'GREEN/main');
    g('update-ref', '-d', 'refs/heads/GREEN/main');
    const holderBefore = unresolvedWorktreeSnapshot(holder, ['a.txt']);
    let runnerCalls = 0;

    const result = land(dir, 'feature/dangling-green-alias', () => {
      runnerCalls++;
      return { pass: 1, failing: [] };
    });

    assert.equal(result.ok, false);
    assert.match(result.lines.join('\n'), /green\/main.*checked out/i);
    assert.equal(runnerCalls, 0, 'a storage-aliased holder refuses before gates');
    assert.deepEqual(unresolvedWorktreeSnapshot(holder, ['a.txt']), holderBefore);
    assert.notEqual(
      spawnSync('git', ['show-ref', '--verify', '--quiet', 'refs/heads/green/main'], { cwd: dir }).status,
      0,
      'the colliding configured spelling is not created behind the holder',
    );
    assert.equal(existsSync(landLockPath(dir)), false);
  } finally {
    try {
      g('worktree', 'remove', '--force', holder);
    } catch {
      rmSync(holder, { recursive: true, force: true });
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land parks instead of advancing when green becomes checked out during gates', () => {
  const { dir, g } = loopRepo();
  const holder = join(dirname(dir), `${basename(dir)}-late green holder`);
  try {
    g('switch', '-q', '-c', 'feature/late-green-holder');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'green/main', 'main');
    const integrationBefore = g('rev-parse', 'main');
    const greenBefore = g('rev-parse', 'green/main');
    let verifiedMerge;
    let holderBefore;

    const result = land(dir, 'feature/late-green-holder', (scratch) => {
      verifiedMerge = gitText(scratch, 'rev-parse', 'HEAD');
      g('worktree', 'add', '-q', holder, 'green/main');
      holderBefore = worktreeSnapshot(holder, ['a.txt']);
      return { pass: 1, failing: [] };
    });

    assert.equal(result.ok, false);
    assert.match(result.lines.join('\n'), /green\/main.*checked out.*verif|checked out.*green\/main.*verif/i);
    assert.equal(g('rev-parse', 'main'), integrationBefore, 'integration does not advance');
    assert.equal(g('rev-parse', 'green/main'), greenBefore, 'green does not advance');
    assert.equal(g('rev-parse', parkedRef(result)), verifiedMerge, 'the verified merge is recoverable');
    assert.deepEqual(
      withoutSharedRefs(worktreeSnapshot(holder, ['a.txt'])),
      withoutSharedRefs(holderBefore),
      'holder HEAD, index, status and file bytes remain identical',
    );
    assert.equal(gitText(holder, 'status', '--porcelain').length, 0, 'the late holder remains clean');
  } finally {
    try {
      g('worktree', 'remove', '--force', holder);
    } catch {
      rmSync(holder, { recursive: true, force: true });
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land parks when green becomes symbolic during gates and never updates its target', () => {
  const { dir, g } = loopRepo();
  try {
    g('switch', '-q', '-c', 'feature/late-green-symref');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'green/main', 'main');
    const integrationBefore = g('rev-parse', 'main');
    const greenBefore = g('rev-parse', 'green/main');
    let verifiedMerge;

    const result = land(dir, 'feature/late-green-symref', (scratch) => {
      verifiedMerge = gitText(scratch, 'rev-parse', 'HEAD');
      g('update-ref', 'refs/heads/green-replacement', greenBefore);
      g('update-ref', '-d', 'refs/heads/green/main');
      g('symbolic-ref', 'refs/heads/green/main', 'refs/heads/green-replacement');
      return { pass: 1, failing: [] };
    });

    assert.equal(result.ok, false);
    assert.match(result.lines.join('\n'), /green\/main.*symbolic|green.*identity.*revalid/i);
    assert.equal(g('rev-parse', 'main'), integrationBefore, 'integration remains at its captured value');
    assert.equal(g('symbolic-ref', 'refs/heads/green/main'), 'refs/heads/green-replacement');
    assert.equal(g('rev-parse', 'green-replacement'), greenBefore, 'the symbolic target is never advanced');
    assert.equal(g('rev-parse', parkedRef(result)), verifiedMerge, 'the verified merge is recoverable');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land preserves a competing green advance and parks without moving integration', () => {
  const { dir, g } = loopRepo();
  try {
    g('switch', '-q', '-c', 'feature/green-cas');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'green/main', 'main');
    g('switch', '-q', '-c', 'feature/green-advance', 'main');
    writeFileSync(join(dir, 'advanced.txt'), 'competing work\n');
    g('add', '-A');
    g('commit', '-qm', 'competing green');
    const competing = g('rev-parse', 'HEAD');
    g('switch', '--detach', '-q', 'main');
    const integrationBefore = g('rev-parse', 'main');
    let verifiedMerge;

    const result = land(dir, 'feature/green-cas', (scratch) => {
      verifiedMerge = gitText(scratch, 'rev-parse', 'HEAD');
      g('update-ref', 'refs/heads/green/main', competing);
      return { pass: 1, failing: [] };
    });

    assert.equal(result.ok, false);
    assert.match(result.lines.join('\n'), /green\/main moved|managed refs.*changed|transaction.*refused/i);
    assert.equal(g('rev-parse', 'main'), integrationBefore, 'integration is not partially advanced');
    assert.equal(g('rev-parse', 'green/main'), competing, 'the competing green advance is preserved');
    assert.equal(g('rev-parse', parkedRef(result)), verifiedMerge, 'the verified merge is recoverable');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land requires the configured green ref to match one exact direct stored ref', () => {
  const { dir, g } = loopRepo();
  try {
    configureConcurrency(dir, { green_prefix: 'GREEN/' });
    g('add', '.ai/rungs.toml');
    g('commit', '-qm', 'configure green');
    g('switch', '-q', '-c', 'feature/green-case');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'green/main', 'main');
    const before = worktreeSnapshot(dir, ['a.txt', '.ai/rungs.toml']);
    let runnerCalls = 0;

    const result = land(dir, 'feature/green-case', () => {
      runnerCalls++;
      return { pass: 1, failing: [] };
    });

    assert.equal(result.ok, false);
    assert.match(result.lines.join('\n'), /GREEN\/main.*exact.*green\/main|stored spelling|GREEN\/main.*case-aliased.*green\/main/i);
    assert.equal(runnerCalls, 0);
    assert.deepEqual(worktreeSnapshot(dir, ['a.txt', '.ai/rungs.toml']), before, 'no ref or repository state changes');
    assert.equal(existsSync(landLockPath(dir)), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land rejects an existing symbolic green ref before gates or mutation', () => {
  const { dir, g } = loopRepo();
  try {
    g('switch', '-q', '-c', 'feature/green-symbolic');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'green-target', 'main');
    g('symbolic-ref', 'refs/heads/green/main', 'refs/heads/green-target');
    const before = worktreeSnapshot(dir, ['a.txt']);
    let runnerCalls = 0;

    const result = land(dir, 'feature/green-symbolic', () => {
      runnerCalls++;
      return { pass: 1, failing: [] };
    });

    assert.equal(result.ok, false);
    assert.match(result.lines.join('\n'), /green\/main.*symbolic|direct.*green\/main/i);
    assert.equal(runnerCalls, 0);
    assert.deepEqual(worktreeSnapshot(dir, ['a.txt']), before, 'the symbolic ref and its target are untouched');
    assert.equal(g('symbolic-ref', 'refs/heads/green/main'), 'refs/heads/green-target');
    assert.equal(existsSync(landLockPath(dir)), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land rejects and preserves a dangling symbolic green ref omitted by for-each-ref', () => {
  const { dir, g } = loopRepo();
  try {
    g('switch', '-q', '-c', 'feature/dangling-green-symref');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('symbolic-ref', 'refs/heads/green/main', 'refs/heads/missing-green-target');
    assert.doesNotMatch(
      g('for-each-ref', '--format=%(refname)', 'refs/heads/'),
      /refs\/heads\/green\/main/,
      'the Git enumerator omits the dangling symref in this regression',
    );
    const common = resolve(dir, g('rev-parse', '--git-common-dir'));
    const symrefPath = join(common, 'refs', 'heads', 'green', 'main');
    const symrefBefore = readFileSync(symrefPath);
    const before = worktreeSnapshot(dir, ['a.txt']);
    let runnerCalls = 0;

    const result = land(dir, 'feature/dangling-green-symref', () => {
      runnerCalls++;
      return { pass: 1, failing: [] };
    });

    assert.equal(result.ok, false);
    assert.match(result.lines.join('\n'), /green\/main.*symbolic.*missing-green-target|direct.*green\/main/i);
    assert.equal(runnerCalls, 0);
    assert.deepEqual(readFileSync(symrefPath), symrefBefore, 'the dangling symref bytes are preserved');
    assert.equal(g('symbolic-ref', 'refs/heads/green/main'), 'refs/heads/missing-green-target');
    assert.deepEqual(worktreeSnapshot(dir, ['a.txt']), before);
    assert.equal(existsSync(landLockPath(dir)), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land detects a dangling green symref in the reftable backend', (t) => {
  let repo;
  try {
    repo = loopRepo('reftable');
  } catch {
    t.skip('installed Git does not support the reftable backend');
    return;
  }
  const { dir, g } = repo;
  try {
    assert.equal(g('rev-parse', '--show-ref-format'), 'reftable');
    g('switch', '-q', '-c', 'feature/reftable-dangling-green');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('symbolic-ref', 'refs/heads/green/main', 'refs/heads/missing-green-target');
    assert.doesNotMatch(g('for-each-ref', '--format=%(refname)', 'refs/heads/'), /refs\/heads\/green\/main/);
    let runnerCalls = 0;

    const result = land(dir, 'feature/reftable-dangling-green', () => {
      runnerCalls++;
      return { pass: 1, failing: [] };
    });

    assert.equal(result.ok, false);
    assert.match(result.lines.join('\n'), /green\/main.*symbolic.*missing-green-target|direct.*green\/main/i);
    assert.equal(runnerCalls, 0);
    assert.equal(g('symbolic-ref', 'refs/heads/green/main'), 'refs/heads/missing-green-target');
    assert.equal(existsSync(landLockPath(dir)), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land rejects coexisting exact and case-aliased managed refs, including packed exact refs', async (t) => {
  await t.test('integration alias', () => {
    const { dir, g } = loopRepo();
    try {
      g('switch', '-q', '-c', 'feature/integration-alias-pair');
      writeFileSync(join(dir, 'a.txt'), 'branch work\n');
      g('add', '-A');
      g('commit', '-qm', 'branch');
      g('switch', '--detach', '-q', 'main');
      g('pack-refs', '--all');
      g('update-ref', '--no-deref', 'refs/heads/MAIN', 'main');
      const rows = g('for-each-ref', '--format=%(refname)', 'refs/heads/').split('\n');
      assert.ok(rows.includes('refs/heads/main') && rows.includes('refs/heads/MAIN'), 'the adversarial pair exists');
      const before = worktreeSnapshot(dir, ['a.txt']);
      let runnerCalls = 0;

      const result = land(dir, 'feature/integration-alias-pair', () => {
        runnerCalls++;
        return { pass: 1, failing: [] };
      });

      assert.equal(result.ok, false);
      assert.match(result.lines.join('\n'), /main.*case-aliased.*MAIN|MAIN.*collides.*main/i);
      assert.equal(runnerCalls, 0);
      assert.deepEqual(worktreeSnapshot(dir, ['a.txt']), before, 'neither stored spelling is changed');
      assert.equal(existsSync(landLockPath(dir)), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  await t.test('green alias', () => {
    const { dir, g } = loopRepo();
    try {
      g('switch', '-q', '-c', 'feature/green-alias-pair');
      writeFileSync(join(dir, 'a.txt'), 'branch work\n');
      g('add', '-A');
      g('commit', '-qm', 'branch');
      g('switch', '--detach', '-q', 'main');
      g('branch', 'green/main', 'main');
      g('pack-refs', '--all');
      g('update-ref', '--no-deref', 'refs/heads/GREEN/main', 'main');
      const rows = g('for-each-ref', '--format=%(refname)', 'refs/heads/').split('\n');
      assert.ok(rows.includes('refs/heads/green/main') && rows.includes('refs/heads/GREEN/main'), 'the adversarial pair exists');
      const before = worktreeSnapshot(dir, ['a.txt']);
      let runnerCalls = 0;

      const result = land(dir, 'feature/green-alias-pair', () => {
        runnerCalls++;
        return { pass: 1, failing: [] };
      });

      assert.equal(result.ok, false);
      assert.match(result.lines.join('\n'), /green\/main.*case-aliased.*GREEN\/main|GREEN\/main.*collides/i);
      assert.equal(runnerCalls, 0);
      assert.deepEqual(worktreeSnapshot(dir, ['a.txt']), before, 'neither stored spelling is changed');
      assert.equal(existsSync(landLockPath(dir)), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  await t.test('non-ASCII integration alias', () => {
    const { dir, g } = loopRepo();
    try {
      configureIntegration(dir, 'Ä');
      g('add', '.ai/rungs.toml');
      g('commit', '-qm', 'configure accented integration');
      g('branch', 'Ä', 'main');
      g('switch', '-q', '-c', 'feature/accented-alias', 'Ä');
      writeFileSync(join(dir, 'a.txt'), 'branch work\n');
      g('add', '-A');
      g('commit', '-qm', 'branch');
      g('switch', '--detach', '-q', 'Ä');
      g('pack-refs', '--all');
      g('update-ref', '--no-deref', 'refs/heads/ä', 'Ä');
      const rows = g('for-each-ref', '--format=%(refname)', 'refs/heads/').split('\n');
      assert.ok(rows.includes('refs/heads/Ä') && rows.includes('refs/heads/ä'), 'the Unicode case pair exists');
      const before = worktreeSnapshot(dir, ['a.txt', '.ai/rungs.toml']);
      let runnerCalls = 0;

      const result = land(dir, 'feature/accented-alias', () => {
        runnerCalls++;
        return { pass: 1, failing: [] };
      });

      assert.equal(result.ok, false);
      assert.match(result.lines.join('\n'), /Ä.*aliased.*ä|ä.*collides.*Ä/i);
      assert.equal(runnerCalls, 0);
      assert.deepEqual(worktreeSnapshot(dir, ['a.txt', '.ai/rungs.toml']), before);
      assert.equal(existsSync(landLockPath(dir)), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  for (const [label, integration, alias] of [
    ['full sharp-S fold', 'ß', 'ss'],
    ['compatibility ligature fold', 'ﬁ', 'fi'],
  ]) {
    await t.test(label, () => {
      const { dir, g } = loopRepo();
      try {
        configureIntegration(dir, integration);
        g('add', '.ai/rungs.toml');
        g('commit', '-qm', 'configure portable integration');
        g('branch', integration, 'main');
        g('switch', '-q', '-c', `feature/${alias}-portable-alias`, integration);
        writeFileSync(join(dir, 'a.txt'), 'branch work\n');
        g('add', '-A');
        g('commit', '-qm', 'branch');
        g('switch', '--detach', '-q', integration);
        g('pack-refs', '--all');
        g('update-ref', '--no-deref', `refs/heads/${alias}`, integration);
        const before = worktreeSnapshot(dir, ['a.txt', '.ai/rungs.toml']);
        let runnerCalls = 0;

        const result = land(dir, `feature/${alias}-portable-alias`, () => {
          runnerCalls++;
          return { pass: 1, failing: [] };
        });

        assert.equal(result.ok, false);
        assert.match(result.lines.join('\n'), /case-aliased|directory\/file-conflicting/);
        assert.equal(runnerCalls, 0);
        assert.deepEqual(worktreeSnapshot(dir, ['a.txt', '.ai/rungs.toml']), before);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
  }
});

test('land rejects a configuration where integration and green are the same ref', () => {
  const { dir, g } = loopRepo();
  try {
    configureConcurrency(dir, { green_prefix: '' });
    g('add', '.ai/rungs.toml');
    g('commit', '-qm', 'collapse green into integration');
    g('switch', '-q', '-c', 'feature/same-managed-ref');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    const before = worktreeSnapshot(dir, ['a.txt', '.ai/rungs.toml']);
    let runnerCalls = 0;

    const result = land(dir, 'feature/same-managed-ref', () => {
      runnerCalls++;
      return { pass: 1, failing: [] };
    });

    assert.equal(result.ok, false);
    assert.match(result.lines.join('\n'), /same direct ref|two distinct managed refs/);
    assert.equal(runnerCalls, 0);
    assert.deepEqual(worktreeSnapshot(dir, ['a.txt', '.ai/rungs.toml']), before);
    assert.equal(existsSync(landLockPath(dir)), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land preserves unsafe preferred parking refs and uses collision-free recovery names', async (t) => {
  await t.test('case alias', () => {
    const { dir, g } = loopRepo();
    try {
      configureConcurrency(dir, { integ_prefix: 'INTEG/' });
      g('add', '.ai/rungs.toml');
      g('commit', '-qm', 'configure parking prefix');
      g('switch', '-q', '-c', 'feature/park-case');
      writeFileSync(join(dir, 'a.txt'), 'branch work\n');
      g('add', '-A');
      g('commit', '-qm', 'branch');
      g('switch', '--detach', '-q', 'main');
      g('branch', 'integ/feature/park-case', 'main');
      g('pack-refs', '--all');
      const before = worktreeSnapshot(dir, ['a.txt', '.ai/rungs.toml']);
      const preferredBefore = g('rev-parse', 'integ/feature/park-case');
      let runnerCalls = 0;
      let verifiedMerge;

      const result = land(dir, 'feature/park-case', (scratch, only) => {
        runnerCalls++;
        if (!only) verifiedMerge = gitText(scratch, 'rev-parse', 'HEAD');
        return introducedFailure(scratch, only);
      });
      const recovery = parkedRef(result);

      assert.equal(result.ok, false);
      assert.equal(runnerCalls, 3, 'merged scratch, base scratch and exact control each run once');
      assert.notEqual(recovery, 'INTEG/feature/park-case');
      assert.equal(g('rev-parse', recovery), verifiedMerge);
      assert.equal(g('rev-parse', 'integ/feature/park-case'), preferredBefore);
      assert.deepEqual(
        withoutSharedRefs(worktreeSnapshot(dir, ['a.txt', '.ai/rungs.toml'])),
        withoutSharedRefs(before),
      );
      assert.equal(existsSync(landLockPath(dir)), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  await t.test('symbolic ref', () => {
    const { dir, g } = loopRepo();
    try {
      g('switch', '-q', '-c', 'feature/park-symbolic');
      writeFileSync(join(dir, 'a.txt'), 'branch work\n');
      g('add', '-A');
      g('commit', '-qm', 'branch');
      g('switch', '--detach', '-q', 'main');
      g('branch', 'park-target', 'main');
      g('symbolic-ref', 'refs/heads/integ/feature/park-symbolic', 'refs/heads/park-target');
      const before = worktreeSnapshot(dir, ['a.txt']);
      const targetBefore = g('rev-parse', 'park-target');
      let runnerCalls = 0;
      let verifiedMerge;

      const result = land(dir, 'feature/park-symbolic', (scratch, only) => {
        runnerCalls++;
        if (!only) verifiedMerge = gitText(scratch, 'rev-parse', 'HEAD');
        return introducedFailure(scratch, only);
      });
      const recovery = parkedRef(result);

      assert.equal(result.ok, false);
      assert.equal(runnerCalls, 3, 'merged scratch, base scratch and exact control each run once');
      assert.notEqual(recovery, 'integ/feature/park-symbolic');
      assert.equal(g('rev-parse', recovery), verifiedMerge);
      assert.equal(g('symbolic-ref', 'refs/heads/integ/feature/park-symbolic'), 'refs/heads/park-target');
      assert.equal(g('rev-parse', 'park-target'), targetBefore);
      assert.deepEqual(withoutSharedRefs(worktreeSnapshot(dir, ['a.txt'])), withoutSharedRefs(before));
      assert.equal(existsSync(landLockPath(dir)), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  await t.test('dangling symbolic ref', () => {
    const { dir, g } = loopRepo();
    try {
      g('switch', '-q', '-c', 'feature/dangling-park-symbolic');
      writeFileSync(join(dir, 'a.txt'), 'branch work\n');
      g('add', '-A');
      g('commit', '-qm', 'branch');
      g('switch', '--detach', '-q', 'main');
      const preferred = 'integ/feature/dangling-park-symbolic';
      g('symbolic-ref', `refs/heads/${preferred}`, 'refs/heads/missing-park-target');
      const common = resolve(dir, g('rev-parse', '--git-common-dir'));
      const symrefPath = join(common, 'refs', 'heads', ...preferred.split('/'));
      const symrefBefore = readFileSync(symrefPath);
      let verifiedMerge;

      const result = land(dir, 'feature/dangling-park-symbolic', (scratch, only) => {
        if (!only) verifiedMerge = gitText(scratch, 'rev-parse', 'HEAD');
        return introducedFailure(scratch, only);
      });
      const recovery = parkedRef(result);

      assert.equal(result.ok, false);
      assert.notEqual(recovery, preferred);
      assert.equal(g('rev-parse', recovery), verifiedMerge);
      assert.deepEqual(readFileSync(symrefPath), symrefBefore, 'the dangling preferred symref is untouched');
      assert.equal(g('symbolic-ref', `refs/heads/${preferred}`), 'refs/heads/missing-park-target');
      assert.notEqual(
        spawnSync('git', ['show-ref', '--verify', '--quiet', 'refs/heads/missing-park-target'], { cwd: dir }).status,
        0,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

test('Git create-only preserves the target despite version-dependent dangling-symref handling', () => {
  const { dir, g } = loopRepo();
  try {
    const oid = g('rev-parse', 'main');
    const candidate = 'refs/heads/rungs-race-proof';
    const target = 'refs/heads/missing-race-target';
    g('symbolic-ref', candidate, target);
    const input = Buffer.from(`option no-deref\0create ${candidate}\0${oid}\0`, 'utf8');

    const write = spawnSync('git', ['update-ref', '--stdin', '-z'], { cwd: dir, input });
    assert.equal(write.error, undefined);
    const symbolic = spawnSync('git', ['symbolic-ref', '--quiet', candidate], {
      cwd: dir,
      encoding: 'utf8',
    });
    if (write.status === 0) {
      assert.notEqual(symbolic.status, 0, 'this Git replaced the racing dangling symref name');
      assert.equal(g('rev-parse', candidate), oid);
    } else {
      assert.notEqual(write.status, null, write.stderr.toString());
      assert.equal(symbolic.status, 0, write.stderr.toString());
      assert.equal(symbolic.stdout.trim(), target, 'this Git refused and preserved the dangling symref');
    }
    assert.notEqual(
      spawnSync('git', ['show-ref', '--verify', '--quiet', target], { cwd: dir }).status,
      0,
      'no-deref still protects the dangling target',
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('introduced failure preserves a checked-out preferred parking ref and allocates a distinct recovery ref', () => {
  const { dir, g } = loopRepo();
  const holder = join(dirname(dir), `${basename(dir)}-parked failure holder`);
  try {
    g('switch', '-q', '-c', 'feature/parked-held-failure');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'green/main', 'main');
    g('branch', 'integ/feature/parked-held-failure', 'main');
    g('worktree', 'add', '-q', holder, 'integ/feature/parked-held-failure');
    const preferredBefore = g('rev-parse', 'integ/feature/parked-held-failure');
    const holderBefore = worktreeSnapshot(holder, ['a.txt']);
    let verifiedMerge;

    const result = land(dir, 'feature/parked-held-failure', (scratch, only) => {
      if (!only) verifiedMerge = gitText(scratch, 'rev-parse', 'HEAD');
      return introducedFailure(scratch, only);
    });
    const recovery = parkedRef(result);

    assert.equal(result.ok, false);
    assert.notEqual(recovery, 'integ/feature/parked-held-failure');
    assert.equal(g('rev-parse', recovery), verifiedMerge);
    assert.equal(g('rev-parse', 'integ/feature/parked-held-failure'), preferredBefore);
    assert.deepEqual(
      withoutSharedRefs(worktreeSnapshot(holder, ['a.txt'])),
      withoutSharedRefs(holderBefore),
      'the parked holder remains byte-identical',
    );
    assert.equal(gitText(holder, 'status', '--porcelain').length, 0);
  } finally {
    try {
      g('worktree', 'remove', '--force', holder);
    } catch {
      rmSync(holder, { recursive: true, force: true });
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('parking skips a dangling preferred ref still held by a worktree', () => {
  const { dir, g } = loopRepo();
  const holder = join(dirname(dir), `${basename(dir)}-dangling parked holder`);
  try {
    g('switch', '-q', '-c', 'feature/dangling-parked');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'integ/feature/dangling-parked', 'main');
    g('worktree', 'add', '-q', holder, 'integ/feature/dangling-parked');
    g('update-ref', '-d', 'refs/heads/integ/feature/dangling-parked');
    const holderBefore = unresolvedWorktreeSnapshot(holder, ['a.txt']);

    const result = land(dir, 'feature/dangling-parked', introducedFailure);
    const recovery = parkedRef(result);

    assert.equal(result.ok, false);
    assert.notEqual(recovery, 'integ/feature/dangling-parked');
    assert.notEqual(
      spawnSync('git', ['show-ref', '--verify', '--quiet', 'refs/heads/integ/feature/dangling-parked'], { cwd: dir }).status,
      0,
      'the missing held ref is not recreated beneath the holder',
    );
    assert.deepEqual(unresolvedWorktreeSnapshot(holder, ['a.txt']), holderBefore);
  } finally {
    try {
      g('worktree', 'remove', '--force', holder);
    } catch {
      rmSync(holder, { recursive: true, force: true });
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('parking skips a preferred ref whose case alias is held by a dangling worktree', () => {
  const { dir, g } = loopRepo();
  const holder = join(dirname(dir), `${basename(dir)}-dangling parked alias holder`);
  try {
    const branch = 'feature/dangling-parked-alias';
    const preferred = `integ/${branch}`;
    const heldAlias = `INTEG/${branch}`;
    g('switch', '-q', '-c', branch);
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', heldAlias, 'main');
    g('worktree', 'add', '-q', holder, heldAlias);
    g('update-ref', '-d', `refs/heads/${heldAlias}`);
    const holderBefore = unresolvedWorktreeSnapshot(holder, ['a.txt']);
    let verifiedMerge;

    const result = land(dir, branch, (scratch, only) => {
      if (!only) verifiedMerge = gitText(scratch, 'rev-parse', 'HEAD');
      return introducedFailure(scratch, only);
    });
    const recovery = parkedRef(result);

    assert.equal(result.ok, false);
    assert.notEqual(recovery, preferred, 'the colliding preferred spelling is never recreated');
    assert.equal(g('rev-parse', recovery), verifiedMerge);
    assert.notEqual(
      spawnSync('git', ['show-ref', '--verify', '--quiet', `refs/heads/${preferred}`], { cwd: dir }).status,
      0,
      'the missing storage-aliased recovery ref stays missing',
    );
    assert.deepEqual(unresolvedWorktreeSnapshot(holder, ['a.txt']), holderBefore);
  } finally {
    try {
      g('worktree', 'remove', '--force', holder);
    } catch {
      rmSync(holder, { recursive: true, force: true });
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('integration CAS refusal preserves a checked-out preferred parking ref and allocates a distinct recovery ref', () => {
  const { dir, g } = loopRepo();
  const holder = join(dirname(dir), `${basename(dir)}-parked cas holder`);
  try {
    g('switch', '-q', '-c', 'feature/parked-held-cas');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '-q', '-c', 'feature/competing', 'main');
    writeFileSync(join(dir, 'competing.txt'), 'competing work\n');
    g('add', '-A');
    g('commit', '-qm', 'competing');
    const competing = g('rev-parse', 'HEAD');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'green/main', 'main');
    g('branch', 'integ/feature/parked-held-cas', 'main');
    g('worktree', 'add', '-q', holder, 'integ/feature/parked-held-cas');
    const greenBefore = g('rev-parse', 'green/main');
    const preferredBefore = g('rev-parse', 'integ/feature/parked-held-cas');
    const holderBefore = worktreeSnapshot(holder, ['a.txt']);
    let verifiedMerge;

    const result = land(dir, 'feature/parked-held-cas', (scratch) => {
      verifiedMerge = gitText(scratch, 'rev-parse', 'HEAD');
      g('update-ref', 'refs/heads/main', competing);
      return { pass: 1, failing: [] };
    });
    const recovery = parkedRef(result);

    assert.equal(result.ok, false);
    assert.notEqual(recovery, 'integ/feature/parked-held-cas');
    assert.equal(g('rev-parse', recovery), verifiedMerge);
    assert.equal(g('rev-parse', 'main'), competing, 'the competing integration advance is preserved');
    assert.equal(g('rev-parse', 'green/main'), greenBefore);
    assert.equal(g('rev-parse', 'integ/feature/parked-held-cas'), preferredBefore);
    assert.deepEqual(withoutSharedRefs(worktreeSnapshot(holder, ['a.txt'])), withoutSharedRefs(holderBefore));
    assert.equal(gitText(holder, 'status', '--porcelain').length, 0);
  } finally {
    try {
      g('worktree', 'remove', '--force', holder);
    } catch {
      rmSync(holder, { recursive: true, force: true });
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('parking preserves distinct work and repeated parking of the same merge is idempotent', () => {
  const { dir, g } = loopRepo();
  const oldAuthorDate = process.env.GIT_AUTHOR_DATE;
  const oldCommitterDate = process.env.GIT_COMMITTER_DATE;
  try {
    g('switch', '-q', '-c', 'feature/idempotent-parking');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'green/main', 'main');
    g('branch', 'integ/feature/idempotent-parking', 'main');
    const distinct = g('rev-parse', 'integ/feature/idempotent-parking');
    process.env.GIT_AUTHOR_DATE = '2001-02-03T04:05:06Z';
    process.env.GIT_COMMITTER_DATE = '2001-02-03T04:05:06Z';

    const first = land(dir, 'feature/idempotent-parking', introducedFailure);
    const firstRecovery = parkedRef(first);
    const firstMerge = g('rev-parse', firstRecovery);
    const refsAfterFirst = g(
      'for-each-ref',
      '--format=%(refname)',
      'refs/heads/integ/feature/idempotent-parking*',
    ).split('\n').filter(Boolean);
    const second = land(dir, 'feature/idempotent-parking', introducedFailure);
    const refsAfterSecond = g(
      'for-each-ref',
      '--format=%(refname)',
      'refs/heads/integ/feature/idempotent-parking*',
    ).split('\n').filter(Boolean);

    assert.equal(first.ok, false);
    assert.equal(second.ok, false);
    assert.notEqual(firstRecovery, 'integ/feature/idempotent-parking');
    assert.equal(parkedRef(second), firstRecovery, 'the existing ref for the same merge is reused');
    assert.equal(g('rev-parse', firstRecovery), firstMerge);
    assert.equal(g('rev-parse', 'integ/feature/idempotent-parking'), distinct, 'distinct work is never overwritten');
    assert.deepEqual(refsAfterSecond, refsAfterFirst, 'retrying creates no duplicate recovery ref');
  } finally {
    if (oldAuthorDate === undefined) delete process.env.GIT_AUTHOR_DATE;
    else process.env.GIT_AUTHOR_DATE = oldAuthorDate;
    if (oldCommitterDate === undefined) delete process.env.GIT_COMMITTER_DATE;
    else process.env.GIT_COMMITTER_DATE = oldCommitterDate;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a parking ref created during gates is preserved and forces a collision-free recovery name', () => {
  const { dir, g } = loopRepo();
  try {
    g('switch', '-q', '-c', 'feature/late-parking');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    const distinct = g('rev-parse', 'main');
    let verifiedMerge;

    const result = land(dir, 'feature/late-parking', (scratch, only) => {
      if (!only) {
        verifiedMerge = gitText(scratch, 'rev-parse', 'HEAD');
        g('update-ref', 'refs/heads/integ/feature/late-parking', distinct);
      }
      return introducedFailure(scratch, only);
    });
    const recovery = parkedRef(result);

    assert.equal(result.ok, false);
    assert.notEqual(recovery, 'integ/feature/late-parking');
    assert.equal(g('rev-parse', 'integ/feature/late-parking'), distinct);
    assert.equal(g('rev-parse', recovery), verifiedMerge);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('parking escapes a directory-file collision under the configured prefix', () => {
  const { dir, g } = loopRepo();
  try {
    g('switch', '-q', '-c', 'feature/df-parking');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'integ', 'main');
    const integBefore = g('rev-parse', 'integ');

    const result = land(dir, 'feature/df-parking', introducedFailure);
    const recovery = parkedRef(result);

    assert.equal(result.ok, false);
    assert.match(recovery, /^rungs-park-[0-9a-f]+$/);
    assert.equal(g('rev-parse', 'integ'), integBefore, 'the blocking operator branch is preserved');
    assert.ok(g('rev-parse', recovery), 'the verified merge is recoverable outside the blocked namespace');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('parking escapes a packed case-aliased ancestor under the configured prefix', () => {
  const { dir, g } = loopRepo();
  try {
    configureConcurrency(dir, { integ_prefix: 'blocked/' });
    g('add', '.ai/rungs.toml');
    g('commit', '-qm', 'configure blocked parking prefix');
    g('switch', '-q', '-c', 'feature/case-df-parking');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'BLOCKED', 'main');
    g('pack-refs', '--all');
    const blockingBefore = g('rev-parse', 'BLOCKED');

    const result = land(dir, 'feature/case-df-parking', introducedFailure);
    const recovery = parkedRef(result);

    assert.equal(result.ok, false);
    assert.match(recovery, /^rungs-park-[0-9a-f]+$/);
    assert.equal(g('rev-parse', 'BLOCKED'), blockingBefore, 'the packed blocking branch is preserved');
    assert.ok(g('rev-parse', recovery));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('parking avoids a case-aliased sibling directory and reuses the exact stored fallback', () => {
  const { dir, g } = loopRepo();
  const oldAuthorDate = process.env.GIT_AUTHOR_DATE;
  const oldCommitterDate = process.env.GIT_COMMITTER_DATE;
  try {
    configureConcurrency(dir, { integ_prefix: 'INTEG/' });
    g('add', '.ai/rungs.toml');
    g('commit', '-qm', 'configure upper parking prefix');
    g('switch', '-q', '-c', 'feature/sibling-case-parking');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'integ/existing', 'main');
    g('pack-refs', '--all');
    const siblingBefore = g('rev-parse', 'integ/existing');
    process.env.GIT_AUTHOR_DATE = '2002-03-04T05:06:07Z';
    process.env.GIT_COMMITTER_DATE = '2002-03-04T05:06:07Z';

    const first = land(dir, 'feature/sibling-case-parking', introducedFailure);
    const recovery = parkedRef(first);
    const stored = g('for-each-ref', '--format=%(refname)', 'refs/heads/').split('\n');
    const second = land(dir, 'feature/sibling-case-parking', introducedFailure);

    assert.equal(first.ok, false);
    assert.equal(second.ok, false);
    assert.match(recovery, /^rungs-park-[0-9a-f]+$/);
    assert.ok(stored.includes(`refs/heads/${recovery}`), 'the reported spelling is the exact stored ref');
    assert.equal(parkedRef(second), recovery, 'the exact fallback is reused on an identical retry');
    assert.equal(g('rev-parse', 'integ/existing'), siblingBefore, 'the case-aliased sibling is preserved');
  } finally {
    if (oldAuthorDate === undefined) delete process.env.GIT_AUTHOR_DATE;
    else process.env.GIT_AUTHOR_DATE = oldAuthorDate;
    if (oldCommitterDate === undefined) delete process.env.GIT_COMMITTER_DATE;
    else process.env.GIT_COMMITTER_DATE = oldCommitterDate;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('atomic ref transaction failure moves neither integration nor green and parks the verified merge', () => {
  const { dir, g } = loopRepo();
  try {
    g('switch', '-q', '-c', 'feature/transaction-failure');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'green/main', 'main');
    const integrationBefore = g('rev-parse', 'main');
    const greenBefore = g('rev-parse', 'green/main');
    const common = resolve(dir, g('rev-parse', '--git-common-dir'));
    const greenLock = join(common, 'refs', 'heads', 'green', 'main.lock');
    mkdirSync(dirname(greenLock), { recursive: true });
    writeFileSync(greenLock, 'competing lock\n');
    let verifiedMerge;

    const result = land(dir, 'feature/transaction-failure', (scratch) => {
      verifiedMerge = gitText(scratch, 'rev-parse', 'HEAD');
      return { pass: 1, failing: [] };
    });

    assert.equal(result.ok, false);
    assert.match(result.lines.join('\n'), /transaction.*refused|managed refs.*unchanged/i);
    assert.equal(g('rev-parse', 'main'), integrationBefore, 'integration is not partially advanced');
    assert.equal(g('rev-parse', 'green/main'), greenBefore, 'green is not partially advanced');
    assert.equal(g('rev-parse', parkedRef(result)), verifiedMerge, 'the verified merge is recoverable');
    assert.equal(readFileSync(greenLock, 'utf8'), 'competing lock\n', 'the competing lock is preserved');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a recovery-enumeration failure retains the scratch worktree at the verified merge', () => {
  const { dir, g } = loopRepo();
  let retained;
  let malformed;
  let mergedBytes;
  try {
    g('switch', '-q', '-c', 'feature/retained-scratch');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    const common = resolve(dir, g('rev-parse', '--git-common-dir'));
    malformed = join(common, 'refs', 'heads', 'malformed-recovery-state');
    let verifiedMerge;

    const result = land(dir, 'feature/retained-scratch', (scratch, only) => {
      if (!only) {
        verifiedMerge = gitText(scratch, 'rev-parse', 'HEAD');
        mergedBytes = readFileSync(join(scratch, 'a.txt'));
        writeFileSync(malformed, 'not-an-object-id\n');
        return { pass: 0, failing: [{ id: 'new-gate', findings: ['new failure'] }] };
      }
      return { pass: 1, failing: [] };
    });
    const match = result.lines.join('\n').match(/detached scratch worktree is retained at (.+)\. Resolve/);
    assert.ok(match, result.lines.join('\n'));
    retained = match[1];

    assert.equal(result.ok, false);
    assert.equal(gitText(retained, 'rev-parse', 'HEAD'), verifiedMerge, 'the retained worktree points at the merge, not the reset base');
    assert.deepEqual(readFileSync(join(retained, 'a.txt')), mergedBytes, 'retention preserves the merged checkout bytes');
    assert.equal(gitText(retained, 'status', '--porcelain'), '', 'the retained merge checkout remains clean');
    const listedWorktrees = g('worktree', 'list', '--porcelain', '-z')
      .split('\0')
      .filter((field) => field.startsWith('worktree '))
      .map((field) => realpathSync.native(field.slice('worktree '.length)));
    assert.ok(
      listedWorktrees.includes(realpathSync.native(retained)),
      'the retained path stays registered as a Git worktree despite platform path aliases',
    );
    assert.equal(existsSync(landLockPath(dir)), false, 'retaining recovery never retains the coordination lock');
  } finally {
    if (malformed) rmSync(malformed, { force: true });
    if (retained) {
      try {
        g('worktree', 'remove', '--force', retained);
      } catch {
        rmSync(retained, { recursive: true, force: true });
      }
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('successful land advances integration and green together and retains an existing recovery ref', () => {
  const { dir, g } = loopRepo();
  try {
    g('switch', '-q', '-c', 'feature/retain-recovery');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'green/main', 'main');
    g('branch', 'integ/feature/retain-recovery', 'main');
    const recoveryBefore = g('rev-parse', 'integ/feature/retain-recovery');

    const result = land(dir, 'feature/retain-recovery', () => ({ pass: 1, failing: [] }));

    assert.equal(result.ok, true, result.lines.join('\n'));
    assert.equal(g('rev-parse', 'main'), g('rev-parse', 'green/main'));
    assert.notEqual(g('rev-parse', 'main'), recoveryBefore);
    assert.equal(
      g('rev-parse', 'integ/feature/retain-recovery'),
      recoveryBefore,
      'Rungs never auto-deletes an operator-visible recovery ref',
    );
    assert.match(result.lines.join('\n'), /recovery refs.*retained|retained.*operator/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land refuses a red merged tree, leaves the integration branch untouched, and parks the merge', () => {
  const { dir, g } = loopRepo();
  try {
    g('branch', 'feature/red');
    execSync('git checkout -q feature/red', { cwd: dir });
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'work');
    g('switch', '--detach', '-q', 'main');

    const before = g('rev-parse', 'main');
    // `only` is set on the merge-base re-run and absent on the merged run, so a
    // runner can answer differently for each. This one is clean at the base and
    // red after the merge: the branch caused it.
    const introduced = (_dir, only) => (only ? { pass: 1, failing: [] } : { pass: 3, failing: [{ id: 'a-gate', findings: ['boom'] }] });
    const r = land(dir, 'feature/red', introduced);

    assert.equal(r.ok, false, 'a failure this branch introduced must not land');
    assert.match(r.lines.join('\n'), /INTRODUCED a-gate/);
    assert.equal(g('rev-parse', 'main'), before, 'the integration branch must be bit-for-bit unchanged');
    assert.match(r.lines.join('\n'), /parked on 'integ\/feature\/red'/);
    assert.ok(g('rev-parse', '--verify', 'refs/heads/integ/feature/red'), 'the merge is kept, not discarded');
    assert.equal(existsSync(join(dir, '.git', 'rungs-land.lock')), false, 'the lock is released');

    // Green now advances it, and marks the result verified.
    const green = () => ({ pass: 4, failing: [] });
    const ok = land(dir, 'feature/red', green);
    assert.equal(ok.ok, true, ok.lines.join('\n'));
    assert.notEqual(g('rev-parse', 'main'), before);
    assert.equal(g('rev-parse', 'green/main'), g('rev-parse', 'main'), 'green marks the verified tip');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land refuses when an ignored invoking-worktree dependency is absent from both scratch states', () => {
  const { dir, g } = loopRepo();
  try {
    mkdirSync(join(dir, '.ai'), { recursive: true });
    writeFileSync(join(dir, '.gitignore'), 'runtime.ok\n');
    writeFileSync(
      join(dir, '.ai', 'gates.toml'),
      [
        '[[gates]]',
        'id = "needs-runtime"',
        'kind = "command"',
        'tier = "fast"',
        'command = "node requires-runtime.mjs"',
        '',
      ].join('\n'),
    );
    writeFileSync(
      join(dir, 'requires-runtime.mjs'),
      [
        "import { existsSync } from 'node:fs';",
        "if (!existsSync('runtime.ok')) {",
        "  process.stderr.write('missing ignored runtime\\r\\ninstall dependencies in this checkout\\r\\n');",
        '  process.exit(7);',
        '}',
        '',
      ].join('\n'),
    );
    g('add', '.gitignore', '.ai/gates.toml', 'requires-runtime.mjs');
    g('commit', '-qm', 'configure ignored command runtime');
    g('switch', '-q', '-c', 'feature/scratch-runtime');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', 'a.txt');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'green/main', 'main');
    writeFileSync(join(dir, 'runtime.ok'), 'installed only in the invoking worktree\n');
    assert.equal(g('status', '--porcelain'), '', 'the ignored runtime does not dirty the control');

    const integrationBefore = g('rev-parse', 'main');
    const greenBefore = g('rev-parse', 'green/main');
    let merged;
    let controlCalls = 0;
    const result = land(dir, 'feature/scratch-runtime', (candidate, only) => {
      if (resolve(candidate) === resolve(dir)) controlCalls++;
      const runs = runGates(candidate, undefined, undefined, only);
      const failing = runs.filter((run) => run.status === 'fail' || run.status === 'error');
      if (failing.length && resolve(candidate) !== resolve(dir)) {
        merged ??= gitText(candidate, 'rev-parse', 'HEAD');
      }
      return {
        pass: runs.filter((run) => run.status === 'pass').length,
        failing: failing.map((run) => ({
          id: run.id,
          findings: run.findings.map((finding) => ({
            identity: finding.identity ?? finding.message,
            diagnostic: finding.message,
          })),
        })),
      };
    });

    assert.equal(result.ok, false, 'two identical failures in one incomplete scratch are not inherited evidence');
    assert.equal(controlCalls, 1, 'the clean detached exact-integration worktree is checked once as the control');
    assert.match(result.lines.join('\n'), /needs-runtime.*scratch.*control|control.*pass.*scratch.*fail/i);
    assert.match(result.lines.join('\n'), /status 7|install dependencies in this checkout/);
    assert.equal(g('rev-parse', 'main'), integrationBefore);
    assert.equal(g('rev-parse', 'green/main'), greenBefore);
    assert.equal(g('rev-parse', parkedRef(result)), merged, 'the unverified merge remains recoverable');
    assert.equal(g('status', '--porcelain'), '', 'the ignored dependency and invoking checkout are untouched');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land attributes inherited and unverified findings independently within one gate', () => {
  const { dir, g } = loopRepo();
  try {
    g('switch', '-q', '-c', 'feature/per-finding-control');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', 'a.txt');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');
    g('branch', 'green/main', 'main');

    const integrationBefore = g('rev-parse', 'main');
    const old = { identity: 'old', diagnostic: 'already red everywhere' };
    const scratchOnly = { identity: 'scratch-only', diagnostic: 'missing ignored runtime' };
    const result = land(dir, 'feature/per-finding-control', (candidate, only) => {
      if (!only || resolve(candidate) !== resolve(dir)) {
        return { pass: 0, failing: [{ id: 'mixed-gate', findings: [old, scratchOnly] }] };
      }
      return { pass: 0, failing: [{ id: 'mixed-gate', findings: [old] }] };
    });

    const output = result.lines.join('\n');
    assert.equal(result.ok, false);
    assert.match(output, /inherited\s+mixed-gate — already red everywhere/);
    assert.match(output, /UNVERIFIED mixed-gate/);
    assert.match(output, /missing ignored runtime/);
    assert.doesNotMatch(output, /INTRODUCED/);
    assert.equal(g('rev-parse', 'main'), integrationBefore);
    assert.equal(g('rev-parse', 'green/main'), integrationBefore);
    assert.ok(g('rev-parse', parkedRef(result)), 'the partially attributed merge remains recoverable');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land refuses scratch failures when no clean detached exact-integration control exists', () => {
  for (const mode of ['attached', 'dirty', 'different-oid']) {
    const { dir, g } = loopRepo();
    try {
      g('switch', '-q', '-c', `feature/no-control-${mode}`);
      writeFileSync(join(dir, 'a.txt'), `branch work ${mode}\n`);
      g('add', 'a.txt');
      g('commit', '-qm', 'branch');
      g('branch', 'green/main', 'main');

      if (mode === 'attached') {
        g('switch', '-q', '-c', 'coordinator', 'main');
      } else if (mode === 'dirty') {
        g('switch', '--detach', '-q', 'main');
        writeFileSync(join(dir, 'a.txt'), 'local dirty control\n');
      } else {
        g('switch', '-q', '-c', 'coordinator', 'main');
        writeFileSync(join(dir, 'coordinator.txt'), 'different control commit\n');
        g('add', 'coordinator.txt');
        g('commit', '-qm', 'different coordinator');
        g('switch', '--detach', '-q', 'HEAD');
      }

      const integrationBefore = g('rev-parse', 'main');
      const greenBefore = g('rev-parse', 'green/main');
      const localBefore = worktreeSnapshot(dir, ['a.txt']);
      let merged;
      let controlCalls = 0;
      const result = land(dir, `feature/no-control-${mode}`, (candidate) => {
        if (resolve(candidate) === resolve(dir)) controlCalls++;
        merged ??= gitText(candidate, 'rev-parse', 'HEAD');
        return { pass: 0, failing: [{ id: 'old-gate', findings: ['same scratch failure'] }] };
      });

      assert.equal(result.ok, false, `${mode}: unavailable control cannot establish inherited red`);
      assert.equal(controlCalls, 0, `${mode}: an ineligible invoking checkout is never run as the control`);
      assert.match(result.lines.join('\n'), /control unavailable|cannot establish inherited/i);
      assert.equal(g('rev-parse', 'main'), integrationBefore);
      assert.equal(g('rev-parse', 'green/main'), greenBefore);
      assert.equal(g('rev-parse', parkedRef(result)), merged);
      assert.deepEqual(
        withoutSharedRefs(worktreeSnapshot(dir, ['a.txt'])),
        withoutSharedRefs(localBefore),
        `${mode}: the invoking checkout, index and local bytes are unchanged`,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

// F-029. A gate that is red for reasons you did not cause and cannot fix is a gate you learn to
// bypass, and a bypassed gate reports nothing. So `land` re-runs each failing gate against the
// merge base and only blocks on what this branch caused — and an unattributable failure blocks,
// because we do not land on an unknown.
test('land distinguishes an inherited failure from an introduced one, and blocks on an unattributable one', () => {
  const { dir, g } = loopRepo();
  try {
    g('branch', 'feature/x');
    execSync('git checkout -q feature/x', { cwd: dir });
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'work');
    g('switch', '--detach', '-q', 'main');
    const before = g('rev-parse', 'main');

    // Red after the merge *and* red at the base: not this branch's doing.
    const red = { id: 'old-gate', findings: ['a.txt: already broken'] };
    let exactControlRuns = 0;
    const inherited = (candidate, only) => {
      if (only && resolve(candidate) === resolve(dir)) exactControlRuns++;
      return only ? { pass: 0, failing: [red] } : { pass: 2, failing: [red] };
    };
    const landed = land(dir, 'feature/x', inherited);

    assert.equal(landed.ok, true, 'a failure that predates the branch must not block it');
    assert.equal(exactControlRuns, 1, 'inherited red is established against the exact invoking control');
    assert.match(landed.lines.join('\n'), /inherited\s+old-gate/);
    assert.doesNotMatch(landed.lines.join('\n'), /INTRODUCED/);
    assert.notEqual(g('rev-parse', 'main'), before, 'the branch landed');
    assert.equal(g('rev-parse', 'green/main'), g('rev-parse', 'main'), 'and the green ref followed it');

    // The blind spot attribution-by-gate created, and the reason it is by finding: an already-red
// gate must not excuse the *new* violations of it this branch brings. Measured before the fix —
    // a branch adding its own broken link landed clean because the link gate was already red.
    g('branch', 'feature/sneaky', 'main');
    execSync('git checkout -q feature/sneaky', { cwd: dir });
    writeFileSync(join(dir, 'c.txt'), 'more\n');
    g('add', '-A');
    g('commit', '-qm', 'sneaky');
    g('switch', '--detach', '-q', 'main');

    const held = g('rev-parse', 'main');
    const sameGateNewFinding = (_d, only) =>
      only
        ? { pass: 0, failing: [{ id: 'old-gate', findings: ['a.txt: already broken'] }] }
        : { pass: 2, failing: [{ id: 'old-gate', findings: ['a.txt: already broken', 'c.txt: brand new'] }] };
    const sneaky = land(dir, 'feature/sneaky', sameGateNewFinding);
    assert.equal(sneaky.ok, false, 'a new violation of an already-red gate is still this branch\'s');
    assert.match(sneaky.lines.join('\n'), /INTRODUCED old-gate — c\.txt: brand new/);
    assert.equal(g('rev-parse', 'main'), held);

    // A gate that ran out of time judged neither tree, so red at the base does not make it inherited.
    g('branch', 'feature/slow', 'main');
    execSync('git checkout -q feature/slow', { cwd: dir });
    writeFileSync(join(dir, 'd.txt'), 'slow\n');
    g('add', '-A');
    g('commit', '-qm', 'slow');
    g('switch', '--detach', '-q', 'main');
    const timesOut = () => ({ pass: 0, failing: [{ id: 'slow-gate', findings: ['stopped after its 5 ms limit'], noVerdict: true }] });
    const slow = land(dir, 'feature/slow', timesOut);
    assert.equal(slow.ok, false, 'a timeout everywhere is still an unknown');
    assert.match(slow.lines.join('\n'), /UNVERIFIED slow-gate — stopped after its 5 ms limit/);
    assert.match(slow.lines.join('\n'), /raise its timeout_ms/);
    assert.doesNotMatch(slow.lines.join('\n'), /inherited\s+slow-gate|INTRODUCED/);
    assert.equal(g('rev-parse', 'main'), held);

    // A base that cannot be gated at all attributes nothing, so everything blocks.
    g('branch', 'feature/y', 'main');
    execSync('git checkout -q feature/y', { cwd: dir });
    writeFileSync(join(dir, 'b.txt'), 'more\n');
    g('add', '-A');
    g('commit', '-qm', 'more');
    g('switch', '--detach', '-q', 'main');

    const tip = g('rev-parse', 'main');
    const unknowable = (_d, only) => {
      if (only) throw new Error('the base could not be gated');
      return { pass: 1, failing: [{ id: 'mystery', findings: ['unknown'] }] };
    };
    const blocked = land(dir, 'feature/y', unknowable);
    assert.equal(blocked.ok, false, 'an unattributable failure must block');
    assert.match(blocked.lines.join('\n'), /INTRODUCED mystery/);
    assert.match(blocked.lines.join('\n'), /do not land on an unknown|could not be gated/);
    assert.equal(g('rev-parse', 'main'), tip, 'and the branch does not move');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land refuses a conflict, and refuses to run while another land holds the lock', () => {
  const { dir, g } = loopRepo();
  try {
    g('branch', 'feature/conflict');
    execSync('git checkout -q feature/conflict', { cwd: dir });
    writeFileSync(join(dir, 'a.txt'), 'theirs\n');
    g('add', '-A');
    g('commit', '-qm', 'theirs');
    execSync('git checkout -q main', { cwd: dir });
    writeFileSync(join(dir, 'a.txt'), 'ours\n');
    g('add', '-A');
    g('commit', '-qm', 'ours');
    g('switch', '--detach', '-q', 'main');

    const before = g('rev-parse', 'main');
    const conflict = land(dir, 'feature/conflict', () => ({ pass: 1, failing: [] }));
    assert.equal(conflict.ok, false);
    assert.match(conflict.lines.join('\n'), /merge conflict/);
    assert.equal(g('rev-parse', 'main'), before);

    // A live holder is refused by name, not silently merged alongside.
    writeFileSync(
      join(dir, '.git', 'rungs-land.lock'),
      JSON.stringify({ pid: process.pid, host: hostname(), started: '2026-08-17T02:00:00Z', branch: 'feature/other' }),
    );
    const busy = land(dir, 'feature/conflict', () => ({ pass: 1, failing: [] }));
    assert.equal(busy.ok, false);
    assert.match(busy.lines.join('\n'), /another land is in progress/);
    assert.match(busy.lines.join('\n'), /feature\/other/, 'it names the holder');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('land keeps its compare-and-swap refusal when integration moves during verification', () => {
  const { dir, g } = loopRepo();
  try {
    g('switch', '-q', '-c', 'feature/cas');
    writeFileSync(join(dir, 'a.txt'), 'branch work\n');
    g('add', '-A');
    g('commit', '-qm', 'branch');
    g('switch', '--detach', '-q', 'main');

    g('switch', '-q', '-c', 'feature/advance', 'main');
    writeFileSync(join(dir, 'advanced.txt'), 'concurrent work\n');
    g('add', '-A');
    g('commit', '-qm', 'advance');
    const advanced = g('rev-parse', 'HEAD');
    g('switch', '--detach', '-q', 'main');
    const before = g('rev-parse', 'main');
    let moved = false;

    const result = land(dir, 'feature/cas', () => {
      if (!moved) {
        g('update-ref', 'refs/heads/main', advanced, before);
        moved = true;
      }
      return { pass: 1, failing: [] };
    });

    assert.equal(result.ok, false);
    assert.match(result.lines.join('\n'), /main moved while this land was verifying/);
    assert.equal(g('rev-parse', 'main'), advanced, 'the concurrent advance is never overwritten');
    assert.notEqual(
      spawnSync('git', ['show-ref', '--verify', '--quiet', 'refs/heads/green/main'], { cwd: dir }).status,
      0,
      'a failed integration CAS does not partially create an initially-missing green ref',
    );
    assert.ok(g('rev-parse', '--verify', 'refs/heads/integ/feature/cas'), 'the verified merge is parked');
    assert.equal(existsSync(landLockPath(dir)), false, 'the land lock is released');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('worktrees reports merged-and-dirty, and never removes anything', () => {
  const { dir, g } = loopRepo();
  const wt = join(dir, '..', `wt-${basename(dir)}`);
  try {
    g('worktree', 'add', '-q', '-b', 'feature/landed', wt, 'main');
    const before = worktrees(dir).rows;
    assert.equal(before.length, 1);
    assert.equal(before[0].merged, true, 'a branch at the tip is merged');
    assert.equal(before[0].state, 'clean');

    writeFileSync(join(wt, 'a.txt'), 'uncommitted\n');
    const after = worktrees(dir).rows;
    assert.equal(after[0].state, 'dirty', 'uncommitted work on a landed branch is the dangerous row');
    assert.ok(existsSync(wt), 'reporting must never remove the worktree');
  } finally {
    rmSync(wt, { recursive: true, force: true });
    rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * WI-089 (F-057). A worktree whose directory is gone is still listed by Git, and
 * `git status` inside it fails. That read failure used to become `dirty = false`
 * and the row printed `merged · prunable`. The failing read here is real — the
 * directory is removed — not a fabricated result object.
 */
test('worktrees keeps a failed status read unknown, with its reason, and never calls it prunable', () => {
  const root = resolve(import.meta.dirname, '..');
  const { dir, g } = loopRepo();
  const wt = join(dir, '..', `wt-gone-${basename(dir)}`);
  try {
    g('worktree', 'add', '-q', '-b', 'feature/vanished', wt, 'main');
    assert.equal(worktrees(dir).rows[0].state, 'clean');
    rmSync(wt, { recursive: true, force: true });
    assert.match(g('worktree', 'list', '--porcelain'), /feature\/vanished/, 'Git still lists the worktree');

    const [row] = worktrees(dir).rows;
    assert.equal(row.branch, 'feature/vanished');
    assert.equal(row.merged, true);
    assert.equal(row.state, 'unknown', 'a failed read is unknown, not clean');
    assert.ok(row.reason && row.reason.length > 0, 'the reason Git gave is kept');
    assert.equal('dirty' in row, false, 'the boolean that hid the failure is gone');

    const listed = spawnSync(process.execPath, [join(root, 'src', 'cli.ts'), 'worktrees', dir], { encoding: 'utf8' });
    const out = listed.stdout.replace(/\x1b\[[0-9;]*m/g, '');
    assert.equal(listed.status, 0, listed.stderr);
    assert.match(out, /merged · status UNKNOWN\s+feature\/vanished/);
    assert.match(out, /could not read its status: /);
    assert.match(out, /1 worktree\(s\) could not be inspected/);
    assert.doesNotMatch(out, /prunable/, 'an unknown tree is never offered for removal');
    assert.match(g('worktree', 'list', '--porcelain'), /feature\/vanished/, 'listing removed nothing, not even the dangling entry');
  } finally {
    rmSync(wt, { recursive: true, force: true });
    rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * WI-077 (F-042, F-045). ADR-0002 promises that an ejected repo keeps every
 * check without rungs. The first runner imported five loose source files whose
 * own imports were never copied, and the launcher every instruction and workflow
 * called kept invoking the pinned npm package. This runs the shipped bundle from
 * a consumer with the producer stripped from PATH and no npm entry point, and
 * requires the ejected surface to agree with the production runner gate by gate.
 */
function stripProducer(root) {
  return (process.env.PATH ?? '')
    .split(delimiter)
    .filter((p) => p && !resolve(p).toLowerCase().startsWith(resolve(root).toLowerCase()))
    .join(delimiter);
}

function treeDigest(dir, rels) {
  const parts = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = join(d, e.name);
      if (e.isDirectory()) walk(full);
      else parts.push(`${full.slice(dir.length)}\0${readFileSync(full, 'utf8')}`);
    }
  };
  walk(join(dir, '.rungs'));
  for (const rel of rels) parts.push(`${rel}\0${readFileSync(join(dir, rel), 'utf8')}`);
  return contentHash(parts.join('\n'));
}

function parseCheckOutput(stdout) {
  const rows = new Map();
  for (const line of stdout.replace(/\x1b\[[0-9;]*m/g, '').split('\n')) {
    const m = /^\s{2}(pass|FAIL|unimpl|error) (\S+)\s+\d+ms(?:\s+(\d+) examined)?/.exec(line);
    if (m) rows.set(m[2], { status: { pass: 'pass', FAIL: 'fail', unimpl: 'unimplemented', error: 'error' }[m[1]], examined: Number(m[3] ?? 0) });
  }
  return rows;
}

test('eject ships a package-free runner whose aggregate and direct checks match the production runner', () => {
  const root = resolve(import.meta.dirname, '..');
  const bundle = join(root, 'dist', 'ejected-runner.mjs');
  assert.ok(existsSync(bundle), 'pretest builds dist/ejected-runner.mjs; run `npm run build` before a direct test run');
  const mods = loadAllModules(join(root, 'modules'));
  const dir = mkdtempSync(join(tmpdir(), 'rungs-eject-consumer-'));
  const env = { ...process.env, PATH: stripProducer(root), npm_execpath: '', NODE_PATH: '', RUNGS_DATE: '2026-09-06' };
  const spawn = (args, extra = {}) => spawnSync(process.execPath, args, { cwd: dir, encoding: 'utf8', env, ...extra });
  const launcher = join(dir, '.ai', 'rungs.mjs');
  const runGate = join(dir, '.rungs', 'run-gate.mjs');

  try {
    const g = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'pipe', encoding: 'utf8' }).trim();
    g('init', '-q', '-b', 'main', '.');
    g('config', 'user.email', 't@t');
    g('config', 'user.name', 't');
    const init = spawnSync(process.execPath, [join(root, 'src', 'cli.ts'), 'init', dir, 'disciplined'], { encoding: 'utf8', env: { ...process.env, RUNGS_DATE: '2026-09-06' } });
    assert.equal(init.status, 0, init.stdout + init.stderr);
    writeFileSync(join(dir, 'repo-ok.mjs'), "console.log('repo check ok');\n");
    writeFileSync(join(dir, 'repo-red.mjs'), "console.error('repo check red');\nprocess.exit(3);\n");
    const registryPath = join(dir, '.ai', 'gates.toml');
    writeFileSync(
      registryPath,
      readFileSync(registryPath, 'utf8') +
        '\n[[gates]]\nid      = "repo-own"\nkind    = "command"\ntier    = "fast"\ncommand = "node repo-ok.mjs"\nwhy     = "the repo\'s own validator survives ejection untouched"\n' +
        '\n[[gates]]\nid      = "repo-red"\nkind    = "command"\ntier    = "full"\ncommand = "node repo-red.mjs"\nwhy     = "a failing repository command must still fail after ejection"\n',
    );
    g('add', '-A');
    g('commit', '-qm', 'seed');

    // Production semantics, recorded before ejection changes the registry.
    const summarise = (runs) => new Map(runs.map((r) => [r.id, { status: r.status, examined: r.examined, findings: r.findings.map((f) => f.message) }]));
    const prodAll = summarise(runGates(dir));
    const prodFast = summarise(runGates(dir, 'fast'));
    assert.ok(prodAll.size > 25 && prodAll.has('repo-own') && prodAll.has('repo-red'));
    assert.equal(prodAll.get('repo-red').status, 'fail');
    assert.ok(prodAll.get('gates-self-tests-both-directions').examined > 0, 'the meta-gate examines the declared gates before ejection');
    assert.throws(() => runGates(dir, 'banana'), UnknownTierError);

    const result = eject(dir, mods, false, '2026-09-06');
    assert.ok(result.gates >= 25, `converted ${result.gates} gates`);
    assert.equal(result.unchanged, false);
    for (const rel of ['.rungs/run-gate.mjs', '.rungs/ejected.json', '.rungs/README.md', '.rungs/tables/gates-structural.json', '.rungs/modules/gates/module.toml', '.rungs/modules/gates/gates/structural.toml']) {
      assert.ok(existsSync(join(dir, rel)), `${rel} is materialised`);
    }
    // Hashes, never the bytes: a failed equality on two 186 KB strings makes the
    // assertion library build a character diff that runs for minutes and
    // exhausts memory. It did, on 2026-09-06, and took the host down with it.
    assert.equal(contentHash(readFileSync(runGate, 'utf8')), contentHash(readFileSync(bundle, 'utf8')), 'the runner is the shipped bundle, byte for byte');
    const registry = readFileSync(registryPath, 'utf8');
    assert.equal(registry.split('# Ejected: gates above run from .rungs/').length - 1, 1, 'one trailer');
    // Hooks and explain-only detectors (ADR-0011) keep their declared kind; everything the runner executes is converted.
    assert.doesNotMatch(registry, /kind\s*=\s*"declared"\n(?![\s\S]{0,400}(?:trigger|surface))/, 'every runner-executed declared gate is converted');
    assert.match(registry, /command = "node \.rungs\/run-gate\.mjs instructions-core-size"/);
    assert.match(registry, /command = "node repo-ok\.mjs"/, 'a repository command keeps its command');
    const forwarder = readFileSync(launcher, 'utf8');
    assert.doesNotMatch(forwarder, /@rungs\/cli|npm/, 'the launcher names no package and no package manager');
    assert.match(forwarder, /process\.execPath/);

    // Aggregate, through the committed launcher, from a shell that cannot see the producer.
    const ejectedAll = spawn([launcher, 'check']);
    assert.equal(ejectedAll.status, 1, ejectedAll.stdout + ejectedAll.stderr);
    const rowsAll = parseCheckOutput(ejectedAll.stdout);
    assert.deepEqual([...rowsAll.keys()], [...prodAll.keys()], 'same gates in the same order');
    // Ejection adds exactly one markdown file, `.rungs/README.md`, so the one gate
    // that scans every `*.md` examines one more file; everything else is identical.
    const addedMarkdown = readdirSync(join(dir, '.rungs')).filter((f) => f.endsWith('.md')).length;
    assert.equal(addedMarkdown, 1);
    for (const [id, prod] of prodAll) {
      assert.equal(rowsAll.get(id).status, prod.status, `${id} status matches production`);
      const expectedExamined = prod.examined + (id === 'gates-links-resolve' ? addedMarkdown : 0);
      assert.equal(rowsAll.get(id).examined, expectedExamined, `${id} examined count matches production`);
    }
    assert.match(ejectedAll.stdout.replace(/\x1b\[[0-9;]*m/g, ''), /repo check red/, 'the failing repository command\'s output survives');
    const recorded = readFileSync(join(dir, '.ai', '.gate-ledger.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    const ledger = recorded.filter((l) => l.kind !== 'run');
    assert.equal(ledger.length, prodAll.size, 'one ledger line per gate per run');
    // EVO-905: the ejected runner keeps recording the run's context, with the version it came from.
    const contexts = recorded.filter((l) => l.kind === 'run');
    assert.equal(contexts.length, 1, 'and one line for the run itself');
    assert.equal(contexts[0].gates, prodAll.size);
    assert.equal(contexts[0].rungs, JSON.parse(readFileSync(join(dir, '.rungs', 'ejected.json'), 'utf8')).rungsVersion);
    // ADR-0005's schema, completed by WI-088: `run` groups one run's rows, `tier` is the gate's.
    assert.deepEqual(Object.keys(ledger[0]), ['at', 'run', 'id', 'status', 'ms', 'examined', 'tier']);
    assert.equal(ledger[0].at, '2026-09-06');
    assert.equal(new Set(ledger.map((l) => l.run)).size, 1, 'every row of one run shares its run id');
    assert.match(ledger[0].run, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);

    const ejectedFast = spawn([launcher, 'check', 'fast']);
    assert.deepEqual([...parseCheckOutput(ejectedFast.stdout).keys()], [...prodFast.keys()], 'fast selects the same subset');
    assert.equal(ejectedFast.status, [...prodFast.values()].some((r) => r.status !== 'pass') ? 1 : 0);
    const ejectedFull = spawn([launcher, 'check', '--full']);
    assert.deepEqual([...parseCheckOutput(ejectedFull.stdout).keys()], [...prodAll.keys()], 'full is the superset');

    const banana = spawn([launcher, 'check', 'banana']);
    assert.equal(banana.status, 1);
    assert.match(banana.stdout, /unknown tier "banana"/);
    const quiet = readFileSync(registryPath, 'utf8').replace('tiers          = ["fast", "full"]', 'tiers          = ["quick", "fast", "full"]');
    assert.notEqual(quiet, registry);
    writeFileSync(registryPath, quiet);
    const empty = spawn([launcher, 'check', 'quick']);
    assert.equal(empty.status, 1, 'a tier that selects nothing is never a pass');
    assert.match(empty.stdout, /no gates in the quick tier/);
    writeFileSync(registryPath, registry);

    const render = spawn([launcher, 'render']);
    assert.equal(render.status, 1);
    assert.match(render.stderr, /ejected/);
    assert.match(render.stderr, /not available/);

    // Direct, one converted gate.
    assert.equal(spawn([runGate, 'instructions-core-size']).status, 0);
    const agents = readFileSync(join(dir, 'AGENTS.md'), 'utf8');
    writeFileSync(join(dir, 'AGENTS.md'), agents + Array.from({ length: 300 }, (_, i) => `padding line ${i}`).join('\n') + '\n');
    const bloated = spawn([runGate, 'instructions-core-size']);
    assert.equal(bloated.status, 1);
    assert.match(bloated.stderr, /AGENTS\.md: \d+ loaded lines/);
    writeFileSync(join(dir, 'AGENTS.md'), agents);
    const repoDirect = spawn([runGate, 'repo-own']);
    assert.equal(repoDirect.status, 2, 'a repository command is not a converted gate');
    assert.equal(spawn([runGate, 'no-such-gate']).status, 2);

    // Idempotence: a second eject changes nothing, and git agrees.
    g('add', '-A');
    g('commit', '-qm', 'ejected');
    const before = treeDigest(dir, ['.ai/gates.toml', '.ai/rungs.mjs']);
    const again = eject(dir, mods, false, '2026-12-31');
    assert.equal(again.unchanged, true, 'a repeat reproduces every byte, including the original ejection date');
    assert.equal(treeDigest(dir, ['.ai/gates.toml', '.ai/rungs.mjs']), before);
    assert.equal(g('status', '--porcelain'), '');
    assert.deepEqual(eject(dir, mods, true).actions.filter((a) => !a.startsWith('unchanged')), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('eject refuses an edited launcher or a foreign .rungs directory before writing anything', () => {
  const root = resolve(import.meta.dirname, '..');
  const mods = loadAllModules(join(root, 'modules'));
  const dir = mkdtempSync(join(tmpdir(), 'rungs-eject-refuse-'));
  try {
    const init = spawnSync(process.execPath, [join(root, 'src', 'cli.ts'), 'init', dir, 'tracked'], { encoding: 'utf8', env: { ...process.env, RUNGS_DATE: '2026-09-06' } });
    assert.equal(init.status, 0, init.stdout + init.stderr);
    const registryPath = join(dir, '.ai', 'gates.toml');
    const launcher = join(dir, '.ai', 'rungs.mjs');
    const registryBefore = readFileSync(registryPath, 'utf8');

    mkdirSync(join(dir, '.rungs'));
    writeFileSync(join(dir, '.rungs', 'notes.txt'), 'the consumer already uses this directory\n');
    assert.throws(() => eject(dir, mods, false, '2026-09-06'), EjectRefusal);
    assert.equal(readFileSync(registryPath, 'utf8'), registryBefore, 'the registry is untouched');
    assert.equal(existsSync(join(dir, '.rungs', 'run-gate.mjs')), false);
    rmSync(join(dir, '.rungs'), { recursive: true, force: true });

    const edited = `${readFileSync(launcher, 'utf8')}\n// consumer edit\n`;
    writeFileSync(launcher, edited);
    assert.throws(() => eject(dir, mods, false, '2026-09-06'), (error) => error instanceof EjectRefusal && /edited/.test(error.message));
    assert.equal(readFileSync(launcher, 'utf8'), edited, 'a diverged launcher is never overwritten');
    assert.equal(readFileSync(registryPath, 'utf8'), registryBefore);
    assert.equal(existsSync(join(dir, '.rungs')), false, 'nothing was written under .rungs/');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * F-061 / WI-093. `add` on an initialised repo used to rewrite `.ai/rungs.toml`
 * with that run's dependency closure only, so every other installed module
 * vanished from the record along with the launcher hash: `doctor` then called
 * them someone else's, `upgrade` skipped them, `eject` refused the launcher.
 */
test('add after init extends the install record instead of replacing it', () => {
  const root = resolve(import.meta.dirname, '..');
  const dir = mkdtempSync(join(tmpdir(), 'rungs-add-after-init-'));
  const cli = (...args) => spawnSync(process.execPath, [join(root, 'src', 'cli.ts'), ...args], { encoding: 'utf8', env: { ...process.env, RUNGS_DATE: '2026-09-06' } });
  const plain = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
  const modulesOf = (text) => [...text.matchAll(/^\[modules\.([^\].\s]+)\]/gm)].map((m) => m[1]);
  try {
    const init = cli('init', dir, 'tracked');
    assert.equal(init.status, 0, init.stdout + init.stderr);
    const recordPath = join(dir, '.ai', 'rungs.toml');
    const before = readFileSync(recordPath, 'utf8');
    const recordedBefore = modulesOf(before);
    assert.ok(recordedBefore.length >= 5 && !recordedBefore.includes('ci'), recordedBefore.join(','));
    assert.match(before, /^"\.ai\/rungs\.mjs" = "[0-9a-f]+"$/m, 'init records the launcher hash');

    const added = cli('add', 'ci', '--into', dir);
    assert.equal(added.status, 0, added.stdout + added.stderr);
    const after = readFileSync(recordPath, 'utf8');
    assert.ok(after.startsWith(before.replace(/\s+$/, '')), 'every recorded line survives byte for byte');
    assert.deepEqual(modulesOf(after), [...recordedBefore, 'ci']);
    assert.equal(parseToml(after).modules.ci.version, loadManifest(join(root, 'modules', 'ci')).version);
    assert.match(after, /^"\.ai\/rungs\.mjs" = "[0-9a-f]+"$/m, 'the launcher hash is still recorded');

    const doctor = cli('doctor', dir);
    assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr);
    for (const name of [...recordedBefore, 'ci']) {
      assert.match(plain(doctor.stdout), new RegExp(`^\\s+${name}\\s+ours`, 'm'), `${name} is still ours after add`);
    }
    const upgrade = cli('upgrade', dir);
    assert.equal(upgrade.status, 0, upgrade.stdout + upgrade.stderr);
    for (const name of recordedBefore) {
      assert.match(plain(upgrade.stdout), new RegExp(`^\\s+${name}\\s+\\d+\\.\\d+\\.\\d+`, 'm'), `upgrade still sees ${name}`);
    }

    const again = cli('add', 'ci', '--into', dir);
    assert.equal(again.status, 0, again.stdout + again.stderr);
    assert.equal(readFileSync(recordPath, 'utf8'), after, 'a repeated add changes nothing');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * F-063 / WI-094. The CLI parsed `check [path] [tier]` and the ejected runner
 * `check [tier]`, so `node .ai/rungs.mjs check full` selected the full tier
 * after ejection and looked for a repository named `full` before it.
 */
test('check takes the same [path] [tier] grammar through the CLI and the ejected runner', () => {
  const root = resolve(import.meta.dirname, '..');
  const dir = mkdtempSync(join(tmpdir(), 'rungs-check-grammar-'));
  const elsewhere = mkdtempSync(join(tmpdir(), 'rungs-check-elsewhere-'));
  const env = { ...process.env, RUNGS_DATE: '2026-09-06' };
  const cli = (cwd, ...args) => spawnSync(process.execPath, [join(root, 'src', 'cli.ts'), ...args], { cwd, encoding: 'utf8', env });
  const launcher = (cwd, ...args) => spawnSync(process.execPath, [join(dir, '.ai', 'rungs.mjs'), ...args], { cwd, encoding: 'utf8', env });
  const plain = (r) => (r.stdout + r.stderr).replace(/\x1b\[[0-9;]*m/g, '');
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@x', ...args], { cwd: dir, stdio: 'pipe' });
  try {
    git('init', '-q', '-b', 'main', '.');
    const init = cli(dir, 'init', dir, 'tracked');
    assert.equal(init.status, 0, plain(init));
    git('add', '--all');
    git('commit', '-q', '-m', 'scaffold');

    const explicit = cli(dir, 'check', dir, 'full');
    assert.equal(explicit.status, 0, plain(explicit));
    assert.match(plain(explicit), /\(full tier\)/);
    const lone = cli(dir, 'check', 'full');
    assert.equal(lone.status, 0, plain(lone));
    assert.match(plain(lone), /\(full tier\)/, 'a lone positional that is no directory is the tier');
    const unknown = cli(dir, 'check', 'nonsense');
    assert.equal(unknown.status, 1);
    assert.match(plain(unknown), /unknown tier "nonsense"/);
    assert.doesNotMatch(plain(unknown), /no gates registered/);
    const dotPath = cli(dir, 'check', '.', 'full');
    assert.equal(dotPath.status, 0, plain(dotPath));

    const ejected = cli(dir, 'eject', dir);
    assert.equal(ejected.status, 0, plain(ejected));
    for (const args of [['check', 'full'], ['check', '.', 'full'], ['check', dir, 'full'], ['check', '--full']]) {
      const run = launcher(dir, ...args);
      assert.equal(run.status, 0, `${args.join(' ')}: ${plain(run)}`);
      assert.match(plain(run), /\(full tier\)/, args.join(' '));
    }
    const foreign = launcher(dir, 'check', elsewhere, 'full');
    assert.equal(foreign.status, 1, plain(foreign));
    assert.match(plain(foreign), /checks .* only/);
    const ejectedUnknown = launcher(dir, 'check', 'nonsense');
    assert.equal(ejectedUnknown.status, 1);
    assert.match(plain(ejectedUnknown), /unknown tier "nonsense"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(elsewhere, { recursive: true, force: true });
  }
});

/**
 * F-059 / WI-095. The guarded assert refuses to diff two large values that
 * differ, at once and naming the digest form; everything else is untouched.
 * The gate that holds every test file to it is exercised against copies.
 */
test('the guarded assert fails fast on large differing values and the gate holds test files to it', () => {
  const big = 'x'.repeat(64 * 1024);
  const bigButOne = `${big.slice(0, -1)}y`;
  const started = Date.now();
  assert.throws(
    () => assert.equal(big, bigButOne, 'artefact bytes'),
    (error) => error instanceof assert.AssertionError && /artefact bytes: assert\.equal on 65,536 bytes/.test(error.message) && /compare digests/.test(error.message) && /F-059/.test(error.message),
  );
  assert.throws(() => assert.deepEqual(Buffer.from(big), big), /Buffer vs string/, 'a Buffer against a string is the F-059 shape');
  assert.ok(Date.now() - started < 1000, 'the refusal costs nothing measurable');
  assert.equal(big, `${big}`, 'equal large strings pass as before');
  assert.deepEqual(Buffer.from(big), Buffer.from(big), 'equal large buffers pass as before');
  assert.throws(() => assert.equal('small', 'smal'), (error) => error instanceof assert.AssertionError && /'small'/.test(error.message), 'small mismatches keep the ordinary diff');
  assert.notEqual(big, bigButOne, 'a negative assertion on differing large values passes without a diff');

  const root = resolve(import.meta.dirname, '..');
  // The copied script, so it resolves its root to the copy rather than to this repository.
  const gate = (dir) => spawnSync(process.execPath, [join(dir, 'scripts', 'check-test-assert-guard.mjs')], { cwd: dir, encoding: 'utf8' });
  const copy = mkdtempSync(join(tmpdir(), 'rungs-assert-guard-'));
  try {
    mkdirSync(join(copy, 'scripts'));
    mkdirSync(join(copy, 'test'));
    writeFileSync(join(copy, 'scripts', 'check-test-assert-guard.mjs'), readFileSync(join(root, 'scripts', 'check-test-assert-guard.mjs'), 'utf8'));
    writeFileSync(join(copy, 'package.json'), JSON.stringify({ scripts: { test: 'node --max-old-space-size=2048 --test test/*.test.js' } }));
    writeFileSync(join(copy, 'test', 'a.test.js'), "import assert from './assert.js';\nimport test from 'node:test';\n");
    const clean = gate(copy);
    assert.equal(clean.status, 0, clean.stdout + clean.stderr);
    assert.match(clean.stdout, /1 test file\(s\) import the guarded assert/);

    writeFileSync(join(copy, 'test', 'b.test.js'), "import assert from 'node:assert/strict';\nimport test from 'node:test';\n");
    const bypass = gate(copy);
    assert.equal(bypass.status, 1);
    assert.match(bypass.stderr, /test\/b\.test\.js: does not import assert from '\.\/assert\.js'/);
    assert.match(bypass.stderr, /imports 'node:assert\/strict' directly/);
    rmSync(join(copy, 'test', 'b.test.js'));

    writeFileSync(join(copy, 'package.json'), JSON.stringify({ scripts: { test: 'node --test test/*.test.js' } }));
    const uncapped = gate(copy);
    assert.equal(uncapped.status, 1);
    assert.match(uncapped.stderr, /no --max-old-space-size cap/);
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
});

/**
 * F-060 / WI-096. The private PreToolUse hook matched `-c`/`-e` anywhere after
 * an interpreter token on the same line, and inside heredoc bodies being
 * written to files, so honest multi-line commands were refused three times in
 * one session. It now judges the interpreter's own argument segment only.
 */
test('the private inline-interpreter hook refuses piped scripts and nothing else', () => {
  const hook = resolve(import.meta.dirname, '..', '.claude', 'hooks', 'no-inline-interpreter-scripts.mjs');
  const run = (command, tool = 'Bash') => spawnSync(process.execPath, [hook], { encoding: 'utf8', input: JSON.stringify({ tool_name: tool, tool_input: { command } }) });
  const refused = {
    'multi-line -e': 'node -e "const a = 1;\nconsole.log(a)"',
    'multi-line python -c': 'python3 -c "import os\nprint(1)"',
    'heredoc into python': "python - <<'PY'\nprint(1)\nPY",
    'heredoc into node': 'node <<EOF\nconsole.log(1)\nEOF',
  };
  for (const [label, command] of Object.entries(refused)) {
    const r = run(command);
    assert.equal(r.status, 2, `${label} must be refused: ${r.stderr}`);
    assert.match(r.stderr, /Blocked: this pipes a multi-line script into an interpreter/);
  }
  const allowed = {
    'single-line -e': 'node -e "console.log(1+1)"',
    'git -c after node on the same line': 'node src/cli.ts check . && git -c user.name=x commit -q -F msg.txt\ngit log -1',
    'grep -c after a node script': 'node scripts/x.mjs && grep -c "^| F-058 |" docs/FINDINGS.md\necho done',
    'heredoc written to a file whose body names node -e': "cat > \"$S/canary.sh\" <<'EOF'\nnode -e 'console.log(1)'\nnode -e 'console.log(2)'\nEOF\nbash \"$S/canary.sh\"",
    'commit message from stdin': "git commit -F- <<'EOF'\nfix: something\n\nbody\nEOF",
  };
  for (const [label, command] of Object.entries(allowed)) {
    const r = run(command);
    assert.equal(r.status, 0, `${label} must be allowed: ${r.stderr}`);
  }
  assert.equal(run('node -e "a\nb"', 'Read').status, 0, 'only Bash is judged');
});

/**
 * WI-086 (F-054, ADR-0010). The `instructions` module declared a shell-safety hook
 * with four fixtures since it shipped and no engine implemented the name, so the
 * registry entry reached every consumer and the protection reached none.
 */
const HOOK_GATE = 'instructions-shell-backticks';
const hookPayload = (command, tool = 'Bash') => JSON.stringify({ tool_name: tool, tool_input: { command } });

test('the shell-safety hook engine executes its shipped fixtures and refuses only what the table refuses', () => {
  const root = resolve(import.meta.dirname, '..');
  const table = loadTable('instructions/core.toml', root);
  assert.ok(table, 'the instructions table loads');
  const section = selectEngineTable(table, 'shell-safety', HOOK_GATE);
  const blocks = table.self_test.filter((b) => b.gate === HOOK_GATE).map((b) => ({ expect: b.expect, input: b.input }));
  assert.equal(blocks.length, 4, 'four shipped fixtures');
  assert.deepEqual(runSelfTests(HOOK_GATE, 'shell-safety', section, blocks).map((r) => r.outcome), ['ok', 'ok', 'ok', 'ok']);

  assert.equal(evaluateShellSafety(section, 'node -e "fs.writeFileSync(\'a.md\', \'see `foo`\')"').length, 1, 'the motivating command is refused');
  assert.equal(evaluateShellSafety(section, 'cat <<EOF > a.md').length, 1);
  assert.equal(evaluateShellSafety(section, "cat <<'EOF' > a.md").length, 0, 'a quoted heredoc is the prescribed fix');
  assert.equal(evaluateShellSafety(section, 'node scripts/edit.mjs').length, 0);
  assert.equal(evaluateShellSafety(section, "node -e 'const x = `a`'").length, 0, 'a single-quoted -e string has no shell quoting layer');
  const broken = evaluateShellSafety({ refuse: [{ pattern: '(', why: 'x' }] }, 'anything');
  assert.match(broken[0].message, /not a valid regular expression/, 'a table defect is reported, never skipped');
  const misuse = ENGINES['shell-safety']({}, root, ['a.md']);
  assert.equal(misuse.examined, 0);
  assert.equal(misuse.findings.length, 1, 'running a hook engine over files is never green');
});

test('hooks reach the Claude harness through the pinned launcher and degrade everywhere else', () => {
  const root = resolve(import.meta.dirname, '..');
  const mods = loadAllModules(join(root, 'modules'));
  const instructions = mods.find((m) => m.name === 'instructions');
  const dir = mkdtempSync(join(tmpdir(), 'rungs-hooks-'));
  const settingsPath = join(dir, '.claude', 'settings.json');
  try {
    // A consumer that already has a settings file with its own hook and its own indentation.
    mkdirSync(join(dir, '.claude'), { recursive: true });
    const existing = {
      permissions: { allow: ['Bash(npm test)'] },
      hooks: { PreToolUse: [{ matcher: 'Edit', hooks: [{ type: 'command', command: 'node .claude/hooks/mine.mjs' }] }] },
    };
    writeFileSync(settingsPath, `${JSON.stringify(existing, null, 4)}\n`);
    const init = spawnSync(process.execPath, [join(root, 'src', 'cli.ts'), 'init', dir, 'tracked'], { encoding: 'utf8', env: { ...process.env, RUNGS_DATE: '2026-09-06' } });
    assert.equal(init.status, 0, init.stdout + init.stderr);
    assert.match(init.stdout.replace(/\x1b\[[0-9;]*m/g, ''), /hook\s+\.claude\/settings\.json → PreToolUse — instructions-shell-backticks registered/);

    const merged = JSON.parse(readFileSync(settingsPath, 'utf8'));
    assert.deepEqual(merged.permissions, existing.permissions, 'unrelated settings survive');
    assert.deepEqual(merged.hooks.PreToolUse[0], existing.hooks.PreToolUse[0], 'the consumer\'s own hook survives, first');
    assert.deepEqual(merged.hooks.PreToolUse[1], {
      matcher: 'Bash|PowerShell',
      hooks: [{ type: 'command', command: 'node .ai/rungs.mjs hook instructions-shell-backticks' }],
    });
    assert.match(readFileSync(settingsPath, 'utf8'), /\n {4}"permissions"/, 'the file keeps its own indentation');

    const bytes = readFileSync(settingsPath, 'utf8');
    const repeat = registerHooks([instructions], dir, ['claude', 'agents-md'], false);
    assert.deepEqual(repeat.map((a) => a.note), ['instructions-shell-backticks already present']);
    assert.equal(readFileSync(settingsPath, 'utf8'), bytes, 'a repeat adds nothing');
    const dry = registerHooks([instructions], dir, ['claude'], true);
    assert.equal(readFileSync(settingsPath, 'utf8'), bytes);
    assert.equal(dry.length, 1);

    const report = readFileSync(join(dir, '.ai', 'render-report.md'), 'utf8');
    assert.match(report, /`hook instructions-shell-backticks` \| claude \| `\.claude\/settings\.json` \| — \|/);
    assert.match(report, /`hook instructions-shell-backticks` \| agents-md \| \*\*not emitted\*\* \| hook not emitted: agents-md has no hook mechanism, so this protection is Claude-only \(ADR-0001\)/);
    const copilotOnly = hookRenderEntries(dir, ['copilot', 'agents-md']);
    assert.equal(copilotOnly.length, 2);
    assert.ok(copilotOnly.every((e) => e.degraded && !e.target), 'a matrix without Claude gets two degradation rows and no target');
    const none = registerHooks([instructions], dir, ['copilot', 'agents-md'], false);
    assert.match(none[0].note ?? '', /not emitted/);
    assert.equal(readFileSync(settingsPath, 'utf8'), bytes, 'a matrix without Claude writes nothing under .claude/');

    // The dispatch contract: 2 blocks, 0 permits, 1 is "the hook itself is broken" and never blocks.
    const verdict = (payload, gate = HOOK_GATE) => hookVerdict(dir, gate, () => payload);
    const blocked = verdict(hookPayload('node -e "fs.writeFileSync(\'a.md\', \'see `foo`\')"'));
    assert.equal(blocked.exit, 2);
    assert.match(blocked.message, /Blocked by instructions-shell-backticks/);
    assert.match(blocked.message, /backtick inside a double-quoted -e string is command substitution/);
    assert.match(blocked.message, /Why this gate exists/);
    assert.equal(verdict(hookPayload('cat <<EOF > a.md')).exit, 2);
    assert.equal(verdict(hookPayload("cat <<'EOF' > a.md")).exit, 0);
    assert.equal(verdict(hookPayload('node scripts/edit.mjs')).exit, 0);
    assert.equal(verdict(hookPayload('node -e "`x`"', 'Edit')).exit, 0, 'a tool outside the matcher is never blocked');
    assert.equal(verdict('not json').exit, 0, 'unreadable input never blocks the session');
    assert.equal(verdict(hookPayload('x'), 'no-such-gate').exit, 1);
    assert.equal(verdict(hookPayload('x'), 'instructions-core-size').exit, 1, 'a runner gate is not a hook');

    // Malformed settings refuse the operation before anything is written.
    writeFileSync(settingsPath, '{ not json');
    assert.throws(() => preflightHooks([instructions], dir, ['claude']), HookRefusal);
    assert.throws(() => registerHooks([instructions], dir, ['claude'], false), HookRefusal);
    assert.equal(readFileSync(settingsPath, 'utf8'), '{ not json', 'a malformed file is never overwritten');
    writeFileSync(settingsPath, bytes);

    // After ejection the entry still points at something that works.
    assert.ok(existsSync(join(root, 'dist', 'ejected-runner.mjs')), 'pretest builds the runner');
    eject(dir, mods, false, '2026-09-06');
    const env = { ...process.env, PATH: stripProducer(root), npm_execpath: '', NODE_PATH: '' };
    const launcher = join(dir, '.ai', 'rungs.mjs');
    const dispatch = (payload) => spawnSync(process.execPath, [launcher, 'hook', HOOK_GATE], { cwd: dir, encoding: 'utf8', env, input: payload });
    const ejectedBlock = dispatch(hookPayload('node -e "fs.writeFileSync(\'a.md\', \'see `foo`\')"'));
    assert.equal(ejectedBlock.status, 2, ejectedBlock.stderr);
    assert.match(ejectedBlock.stderr, /Blocked by instructions-shell-backticks/);
    assert.equal(dispatch(hookPayload("cat <<'EOF' > a.md")).status, 0);
    assert.equal(dispatch(hookPayload('node scripts/edit.mjs')).status, 0);
    const direct = spawnSync(process.execPath, [join(dir, '.rungs', 'run-gate.mjs'), HOOK_GATE], { cwd: dir, encoding: 'utf8', env });
    assert.equal(direct.status, 2, 'a hook is not a file gate');
    assert.match(direct.stderr, /is a hook/);
    assert.match(readFileSync(join(dir, '.ai', 'gates.toml'), 'utf8'), /id\s*=\s*"instructions-shell-backticks"\nkind\s*=\s*"declared"/, 'a hook keeps its declared kind after ejection');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * WI-087. This repo's meta-gate sees only the gates registered here, so a fixture
 * in a module this repo does not install can disagree with its engine for ever
 * without any gate noticing — seven did. This runs every fixture of every
 * bundled module and holds the unrun set to an explicit list with reasons, so
 * the number cannot shrink or grow silently.
 */
test('every shipped self-test fixture executes and agrees, or names the unimplemented rule it waits for', () => {
  const root = resolve(import.meta.dirname, '..');
  const mods = loadAllModules(join(root, 'modules'));
  const params = resolveParams(mods, {}, '.');
  const rows = [];
  for (const mod of mods) {
    const gatesDir = join(mod.dir, 'gates');
    if (!existsSync(gatesDir)) continue;
    for (const file of readdirSync(gatesDir).filter((f) => f.endsWith('.toml'))) {
      const parsed = parseToml(substitute(semanticText(readFileSync(join(gatesDir, file), 'utf8')), mod.name, params));
      for (const block of Array.isArray(parsed.self_test) ? parsed.self_test : []) {
        const gate = mod.gates.find((g) => g.id === block.gate);
        assert.ok(gate?.engine, `${mod.name}/${file}: fixture for '${block.gate}' names a gate the manifest declares`);
        const section = selectEngineTable(parsed, gate.engine, gate.id);
        const [r] = runSelfTests(gate.id, gate.engine, section, [{ expect: String(block.expect), input: block.input, fixture: block.fixture }]);
        rows.push({ module: mod.name, gate: gate.id, expect: r.expect, outcome: r.outcome, detail: r.detail ?? '' });
      }
    }
  }
  const by = (outcome) => rows.filter((r) => r.outcome === outcome);
  assert.ok(rows.length >= 148, `${rows.length} fixtures found`);
  assert.deepEqual(by('mismatch'), [], 'no fixture disagrees with its engine');
  assert.deepEqual(by('error'), [], 'no engine throws on its own fixture');
  // The allowlist. Adding to it is a decision recorded in the module's table; a
  // fixture that stops running for any other reason fails here by name. Empty
  // since WI-097 retired the one gate whose fixtures could not execute (F-062).
  assert.deepEqual(by('unrun').map((r) => `${r.gate} ${r.expect}: ${r.detail}`).sort(), []);
  assert.equal(by('ok').length, rows.length, 'every shipped fixture executes');
});

/**
 * WI-088 (F-055, ADR-0005 Tier A). `fast_budget_ms` was documented as compared
 * against observed durations and nothing read it. `doctor` now reports the
 * first tier's observed serial wall-clock per recorded run beside the budget —
 * a measurement, never a verdict — and says so when the ledger is off, absent,
 * too short or partly unreadable.
 */
test('doctor reports observed fast-tier wall-clock against the declared budget, and names every state the ledger can be in', () => {
  const root = resolve(import.meta.dirname, '..');
  const dir = mkdtempSync(join(tmpdir(), 'rungs-budget-'));
  const registry = (budget, ledger = true) => [
    '[runner]',
    'tiers          = ["fast", "full"]',
    `ledger         = ${ledger}`,
    `fast_budget_ms = ${budget}`,
    '',
    '[[gates]]',
    'id     = "a"',
    'kind   = "command"',
    'tier   = "fast"',
    'command = "node -e 0"',
    '',
  ].join('\n');
  const row = (run, id, ms, tier = 'fast') => JSON.stringify({ at: '2026-09-06', run, id, status: 'pass', ms, examined: 1, tier });
  const doctor = () => {
    const r = spawnSync(process.execPath, [join(root, 'src', 'cli.ts'), 'doctor', dir], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    return (r.stdout + r.stderr).replace(/\x1b\[[0-9;]*m/g, '');
  };
  try {
    mkdirSync(join(dir, '.ai'), { recursive: true });
    writeFileSync(join(dir, '.ai', 'rungs.toml'), '[repo]\nharnesses = ["agents-md"]\n\n[modules.gates]\nversion = "1.1.0"\nstate = "managed"\n');
    writeFileSync(join(dir, '.ai', 'gates.toml'), registry(100));

    assert.match(doctor(), /No ledger yet/, 'absent ledger is named');

    // Ten runs; each run's fast-tier gates sum to 50, 60, … 140 ms; full-tier rows are not counted.
    const runs = Array.from({ length: 10 }, (_, i) => `2026-09-06T00:0${i}:00.000Z`);
    const lines = [];
    runs.forEach((run, i) => {
      lines.push(row(run, 'a', 20 + i * 10), row(run, 'b', 30), row(run, 'slow', 5000, 'full'));
    });
    writeFileSync(join(dir, '.ai', '.gate-ledger.jsonl'), `${lines.join('\n')}\n`);
    let out = doctor();
    assert.match(out, /Fast tier budget \(declared fast_budget_ms = 100\)/);
    assert.match(out, /last 10 run\(s\) of the fast tier: median 95 ms · max 140 ms · 4 over budget/);
    assert.match(out, /A measurement,\s+not a verdict/);
    assert.doesNotMatch(out, /\bscore\b/i, 'ADR-0005 Tier C: no composite, ever');

    writeFileSync(join(dir, '.ai', 'gates.toml'), registry(1000));
    assert.match(doctor(), /0 over budget/, 'raising the budget changes only the comparison');

    // Malformed and pre-schema rows are counted as unreadable, never guessed at.
    writeFileSync(join(dir, '.ai', '.gate-ledger.jsonl'), `${lines.join('\n')}\nnot json\n${JSON.stringify({ at: '2026-09-05', id: 'a', status: 'pass', ms: 5, examined: 1 })}\n`);
    out = doctor();
    assert.match(out, /median 95 ms · max 140 ms/);
    assert.match(out, /2 ledger row\(s\) predate the run\/tier fields or do not parse/);

    // Fewer than three usable runs: the history is too short to compare.
    writeFileSync(join(dir, '.ai', '.gate-ledger.jsonl'), `${lines.slice(0, 6).join('\n')}\n`);
    out = doctor();
    assert.match(out, /only 2 recorded run\(s\)/);
    assert.doesNotMatch(out, /median/);

    // Ledger disabled: said, not silently skipped.
    writeFileSync(join(dir, '.ai', 'gates.toml'), registry(100, false));
    assert.match(doctor(), /Ledger off \(runner\.ledger = false\)/);

    // The runner's own output and exit status are untouched by the comparison.
    writeFileSync(join(dir, '.ai', 'gates.toml'), registry(1));
    const checked = spawnSync(process.execPath, [join(root, 'src', 'cli.ts'), 'check', dir], { encoding: 'utf8' });
    assert.equal(checked.status, 0);
    assert.doesNotMatch(checked.stdout, /Fast tier budget|over budget|fast_budget_ms/, 'check never prints the comparison (pull, not push)');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * WI-061 / ADR-0011. The census is evidence for `doctor --explain` only and never a
 * verdict on enforcement; the stale-command check is a real gate against surfaces
 * that are read. Both run nothing the repository owns.
 */
test('the imperative census reports rows through explain only, never through check, and never says unenforced', () => {
  const root = resolve(import.meta.dirname, '..');
  const dir = mkdtempSync(join(tmpdir(), 'rungs-census-'));
  try {
    // A repo with instructions and no registry at all.
    writeFileSync(join(dir, 'AGENTS.md'), [
      '# Agent policy',
      '',
      '## Rules (MANDATORY)',
      '',
      '- **Never weaken a gate to make a change pass.**',
      '- Status must agree with git.',
      'The build was never green on Windows, and Codex and Claude do not share memory.',
      'The rule reads `Never pipe a multi-line edit through node -e` and a hook enforces it.',
      '',
    ].join('\n'));
    const explained = spawnSync(process.execPath, [join(root, 'src', 'cli.ts'), 'doctor', '--explain', dir], { encoding: 'utf8' });
    const out = (explained.stdout + explained.stderr).replace(/\x1b\[[0-9;]*m/g, '');
    assert.equal(explained.status, 0, out);
    assert.match(out, /instructions-imperatives\s+2 findings/, 'two rules, and neither the narrative line nor the quoted span');
    assert.match(out, /line 5: never — /);
    assert.match(out, /line 6: must — /);
    assert.doesNotMatch(out, /unenforced|not enforced|no gate|has no gate|without a gate/i, 'ADR-0011: no enforcement claim, on a repo with no registry');

    // The same census through a registry: `check` never runs it, `explain` does, eject leaves it alone.
    mkdirSync(join(dir, '.ai'), { recursive: true });
    writeFileSync(join(dir, '.ai', 'gates.toml'), [
      '[runner]',
      'tiers = ["fast", "full"]',
      '',
      '[[gates]]',
      'id = "instructions-imperatives"',
      'kind = "declared"',
      'engine = "imperative-census"',
      'table = "instructions/core.toml"',
      'surface = "explain"',
      '',
      '[[gates]]',
      'id = "instructions-stale-commands"',
      'kind = "declared"',
      'engine = "command-reference"',
      'table = "instructions/core.toml"',
      'tier = "fast"',
      '',
    ].join('\n'));
    const runs = runGates(dir);
    assert.deepEqual(runs.map((r) => r.id), ['instructions-stale-commands'], 'check never executes an explain-only detector');
    assert.equal(runs[0].status, 'pass', 'no package.json and no rungs invocation: no surface, no finding');
    const ejected = eject(dir, loadAllModules(join(root, 'modules')), true, '2026-09-06');
    assert.equal(ejected.gates, 1, 'eject converts the runner gate and leaves the explain-only detector declared');

    // The stale-command gate fires only where the surface exists and disagrees.
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', scripts: { build: 'x', test: 'x' } }));
    writeFileSync(join(dir, 'AGENTS.md'), [
      'Run `npm run lint` and `npm run build` before pushing, then `node .ai/rungs.mjs backlog archive`.',
      '',
      '```bash',
      'node .ai/rungs.mjs verify',
      '```',
      '',
    ].join('\n'));
    const [stale] = runGates(dir);
    assert.equal(stale.status, 'fail');
    const messages = stale.findings.map((f) => f.message);
    assert.equal(messages.length, 2, messages.join('\n'));
    assert.match(messages[0], /`npm run lint` — package\.json has no script 'lint'/);
    assert.match(messages[1], /`rungs verify` — not a command this CLI dispatches/);
    writeFileSync(join(dir, 'AGENTS.md'), 'Run `npm run build`, then `node .ai/rungs.mjs check`.\n');
    assert.equal(runGates(dir)[0].status, 'pass');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * WI-087. A managed block's body inside a module-owned file is generated, so it
 * must not count toward ownership: `render` filling the ADR index made the file
 * read as diverged and `upgrade` refuse it. Deleting the block is still an edit.
 */
test('ownership ignores a filled managed block but not a deleted one', () => {
  const emitted = '# Decisions\n\n<!-- rungs:begin adr-index -->\n<!-- Generated by `rungs render`. -->\n<!-- rungs:end adr-index -->\n\nprose\n';
  const filled = emitted.replace(
    '<!-- Generated by `rungs render`. -->\n',
    '<!-- Generated by `rungs render` from docs/decisions/ADR-*.md. -->\n| id | title |\n| --- | --- |\n| [ADR-0001](a.md) | x |\n',
  );
  const deleted = '# Decisions\n\nprose\n';
  const edited = emitted.replace('prose', 'my prose');
  assert.equal(ownershipHash(filled), ownershipHash(emitted), 'a filled block is the emitted file for ownership');
  assert.notEqual(ownershipHash(deleted), ownershipHash(emitted), 'a deleted block is an edit');
  assert.notEqual(ownershipHash(edited), ownershipHash(emitted), 'an edit outside the block is an edit');
  assert.notEqual(contentHash(filled), contentHash(emitted), 'the raw hash still sees the difference, which is why ownership needs its own');
  const toml = '# rungs:begin gates@1.0.0\n[[gates]]\nid = "x"\n# rungs:end gates\n';
  assert.equal(ownershipHash(toml), ownershipHash(toml.replace('id = "x"\n', 'id = "y"\nwhy = "z"\n')), 'a versioned TOML block body is generated too');
});

/**
 * WI-087. The rules the fixtures turned out to assert and no engine read, each
 * seeded as a violation and then corrected, through the production runner —
 * the same path a consumer's `rungs check` takes.
 */
test('the table rules the fixtures exposed fail on a seeded violation and pass when corrected, through runGates', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rungs-exposed-rules-'));
  const seed = (files) => {
    for (const [rel, body] of Object.entries(files)) {
      const full = join(dir, ...rel.split('/'));
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, body);
    }
  };
  const registry = (id, engine, table) => `[[gates]]\nid = "${id}"\nkind = "declared"\nengine = "${engine}"\ntable = "${table}"\n`;
  const only = (id) => runGates(dir).find((r) => r.id === id);
  const plan = (tier, sections) => `---\ntier: ${tier}\nstatus: active\ncreated: 2026-01-01\n---\n\n${sections.map((s) => `## ${s}\n\ntext\n`).join('\n')}`;
  const tierOne = ['Why', 'Decisions', 'Phases', 'Validation', 'Follow-up'];
  try {
    // `when`: a tier-1 plan is held to the tier-1 list only; a tier-2 plan needs its own sections.
    seed({ '.ai/gates.toml': registry('workflows-plan-sections', 'sections', 'workflows/workflows.toml'), 'docs/plans/a.md': plan(1, tierOne) });
    assert.equal(only('workflows-plan-sections').status, 'pass', 'a complete tier-1 plan is not held to tier-2 sections');
    seed({ 'docs/plans/a.md': plan(2, tierOne) });
    const tierTwo = only('workflows-plan-sections');
    assert.equal(tierTwo.status, 'fail');
    assert.match(tierTwo.findings[0].message, /missing section 'Boundary decision'/);
    rmSync(join(dir, 'docs'), { recursive: true, force: true });

    // `required_subsections`: a Scope without an Out of scope is the sideways-growth shape.
    seed({ '.ai/gates.toml': registry('specs-scope-section', 'sections', 'specs/specs.toml'), 'docs/specs/a.md': '## Purpose\n\ntext\n\n## Scope\n\ntext\n\n### In scope\n\ntext\n' });
    assert.match(only('specs-scope-section').findings[0]?.message ?? '', /missing subsection 'Out of scope' under 'Scope'/);
    seed({ 'docs/specs/a.md': '## Purpose\n\ntext\n\n## Scope\n\ntext\n\n### In scope\n\ntext\n\n### Out of scope\n\ntext\n' });
    assert.equal(only('specs-scope-section').status, 'pass');
    rmSync(join(dir, 'docs'), { recursive: true, force: true });

    // `field_shape` runs for the routing gate only; the spec-purity gate still ignores wording.
    seed({
      '.ai/gates.toml': registry('skills-description-routes', 'frontmatter-schema', 'skills/skills.toml') + registry('skills-spec-pure', 'frontmatter-schema', 'skills/skills.toml'),
      '.claude/skills/x/SKILL.md': '---\nname: x\ndescription: Executes the release process.\n---\n\n# x\n',
    });
    let runs = runGates(dir);
    assert.equal(runs.find((r) => r.id === 'skills-description-routes').status, 'fail');
    assert.equal(runs.find((r) => r.id === 'skills-spec-pure').status, 'pass', 'a terse description is not a purity defect');
    seed({ '.claude/skills/x/SKILL.md': '---\nname: x\ndescription: Cut, tag and ship a release from the active candidate. Use when asked to cut the release, tag a version, hotfix production, or roll back a deploy.\n---\n\n# x\n' });
    runs = runGates(dir);
    assert.equal(runs.find((r) => r.id === 'skills-description-routes').status, 'pass');
    rmSync(join(dir, '.claude'), { recursive: true, force: true });

    // `exempt_marker` on a population: a reason exempts, `-->` is not a reason.
    const audits = (marker) => Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`docs/audits/a-${i}.md`, `<!-- ${marker} -->\n# audit ${i}\n`]));
    seed({ '.ai/gates.toml': registry('audit-output-is-rows', 'file-population', 'audit/audit.toml'), ...audits('audit-doc-ok:') });
    assert.equal(only('audit-output-is-rows').status, 'fail', 'a bare marker exempts nothing');
    seed(audits('audit-doc-ok: retained as regulatory evidence'));
    assert.equal(only('audit-output-is-rows').status, 'pass');
    rmSync(join(dir, 'docs'), { recursive: true, force: true });

    // Register-row ids: a duplicated finding id is now visible inside one file.
    const register = (ids) => `# Findings\n\n<!-- NEXT-ID: F-009 -->\n\n## Open\n\n| Id | Sev | Pri | What | Evidence | When to act | How to fix |\n| --- | --- | --- | --- | --- | --- | --- |\n${ids.map((id) => `| ${id} | high | now | x | y | z | w |`).join('\n')}\n`;
    seed({ '.ai/gates.toml': registry('findings-ids', 'id-integrity', 'findings/findings.toml'), 'docs/backlog/FINDINGS.md': register(['F-001', 'F-001']) });
    assert.match(only('findings-ids').findings[0]?.message ?? '', /id F-001 also claimed/);
    seed({ 'docs/backlog/FINDINGS.md': register(['F-001', 'F-002']) });
    assert.equal(only('findings-ids').status, 'pass');

    // The closure gate's row pattern now matches a real row; a reasoned marker exempts, a bare one does not.
    const closure = (detail) => `# Findings\n\n## Open\n\n| Id | Sev | Pri | What | Evidence | When to act | How to fix |\n| --- | --- | --- | --- | --- | --- | --- |\n| F-001 | high | now | x | y | z | w |\n\n## Closed\n\n| Id | What | Disposition | Reason |\n| --- | --- | --- | --- |\n\n## Detail\n\n### F-001 — x\n\n${detail}\n`;
    seed({ '.ai/gates.toml': registry('findings-self-declared-closure', 'self-declared-closure', 'findings/findings.toml'), 'docs/backlog/FINDINGS.md': closure('**Fixed.**') });
    assert.equal(only('findings-self-declared-closure').status, 'fail', 'an open finding declaring itself fixed is caught on a real row');
    seed({ 'docs/backlog/FINDINGS.md': closure('<!-- closure-ok: -->\n**Fixed.**') });
    assert.equal(only('findings-self-declared-closure').status, 'fail', 'a bare closure marker exempts nothing');
    seed({ 'docs/backlog/FINDINGS.md': closure('<!-- closure-ok: only the mitigation shipped -->\n**Fixed.**') });
    assert.equal(only('findings-self-declared-closure').status, 'pass');
    rmSync(join(dir, 'docs'), { recursive: true, force: true });

    const adr = (n) => `---\nid: ADR-000${n}\ntitle: Decision ${n}\nstatus: accepted\ndate: 2026-01-0${n}\n---\n\n# ADR-000${n}\n`;

    // `file-index`: the shipped template's `—` placeholder is not a listed record. An untouched
    // scaffold with zero decisions passes, its first `render` writes nothing because the template is
    // exactly what render emits for zero sources, and the same placeholder beside one record fails.
    // Counting it failed every fresh consumer's first check (Arena Lab canary, 2026-09-06, WI-091).
    const template = readFileSync(resolve('modules', 'adr', 'files', '{{path}}', 'README.md'), 'utf8')
      .replaceAll('{{path}}', 'docs/decisions')
      .replaceAll('{{id_prefix}}', 'ADR');
    seed({
      '.ai/gates.toml': registry('adr-index-current', 'render-freshness', 'adr/adr.toml'),
      'docs/decisions/README.md': template,
    });
    assert.equal(only('adr-index-current').status, 'pass', 'a placeholder-only index beside zero records passes');
    assert.deepEqual(renderDerivedBlocks(dir), [], 'the shipped template is byte for byte what render emits for zero sources');
    seed({ 'docs/decisions/ADR-0001-a.md': adr(1) });
    assert.match(only('adr-index-current').findings[0]?.message ?? '', /lists 0 row\(s\) for 1 source file\(s\)/);
    assert.deepEqual(renderDerivedBlocks(dir), ['docs/decisions/README.md']);
    assert.equal(only('adr-index-current').status, 'pass');
    rmSync(join(dir, 'docs', 'decisions', 'ADR-0001-a.md'));
    assert.deepEqual(renderDerivedBlocks(dir), ['docs/decisions/README.md'], 'removing the last record renders the placeholder back');
    assert.equal(readFileSync(join(dir, 'docs', 'decisions', 'README.md'), 'utf8'), template, 'and the index is the template again');

    // `file-index`: an empty index beside records fails, and `render` is what fixes it.
    seed({
      '.ai/gates.toml': registry('adr-index-current', 'render-freshness', 'adr/adr.toml'),
      'docs/decisions/README.md': '# Decisions\n\n<!-- rungs:begin adr-index -->\n<!-- rungs:end adr-index -->\n',
      'docs/decisions/ADR-0001-a.md': adr(1),
      'docs/decisions/ADR-0002-b.md': adr(2),
    });
    assert.match(only('adr-index-current').findings[0]?.message ?? '', /lists 0 row\(s\) for 2 source file\(s\)/);
    assert.deepEqual(renderDerivedBlocks(dir), ['docs/decisions/README.md']);
    const index = readFileSync(join(dir, 'docs', 'decisions', 'README.md'), 'utf8');
    assert.match(index, /\| \[ADR-0001\]\(ADR-0001-a\.md\) \| Decision 1 \| accepted \| 2026-01-01 \|/);
    assert.equal(only('adr-index-current').status, 'pass');
    assert.deepEqual(renderDerivedBlocks(dir), [], 'a second render changes nothing');

    // Never rendered: rule sources with no rendering anywhere are stale, not a harness choice.
    seed({
      '.ai/gates.toml': registry('instructions-render-current', 'render-freshness', 'instructions/core.toml'),
      '.ai/rules/backend.md': '---\ndescription: d\nenforcement: review-only\n---\n\nbody\n',
    });
    assert.match(only('instructions-render-current').findings[0]?.message ?? '', /no rendering under any harness directory/);
    seed({ '.claude/rules/backend.md': '<!-- Generated by `rungs render` -->\n\nbody\n' });
    assert.equal(only('instructions-render-current').status, 'pass');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
