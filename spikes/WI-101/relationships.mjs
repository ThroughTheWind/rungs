// WI-101 Pilot A — declared work relationships and explicit session references.
//
// A disposable design harness, not shipped behaviour: it reads the same record shape the local
// inspector produces (id, path, status, fields) and explains one tentative field, `depends_on`,
// plus one tentative declared line in the session document, `active-items:`. Nothing here infers
// an edge from `related`, epic membership, branch names or prose, and nothing here says that a
// record is ready, approved or adequately planned.

export const TENTATIVE_FIELD = 'depends_on';
export const ACTIVE_LINE = /^active-items:\s*(.*)$/gm;

/**
 * What a status means for completion. Declared, never guessed from a name: a status outside every
 * class is `unsupported`, which is the honest answer for a convention this harness was not told.
 */
export const DEFAULT_COMPLETION = Object.freeze({
  completing: ['done'],
  terminal: ['rejected'],
  active: ['planned', 'in_progress', 'review'],
  inactive: ['proposed', 'accepted', 'deferred'],
});

export function classify(status, completion = DEFAULT_COMPLETION) {
  for (const cls of ['completing', 'terminal', 'active', 'inactive'])
    if ((completion[cls] ?? []).includes(status)) return cls;
  return 'unsupported';
}

const ids = (value) => (Array.isArray(value) ? value : typeof value === 'string' && value.trim() ? [value] : []);

/** Explain every declared `depends_on` edge over a set of records. Records are keyed by path; ids may repeat. */
export function explainRelationships(records, options = {}) {
  const field = options.field ?? TENTATIVE_FIELD;
  const completion = options.completion ?? DEFAULT_COMPLETION;
  const byId = new Map();
  for (const record of records) if (record.id) byId.set(record.id, [...(byId.get(record.id) ?? []), record]);
  const explained = records.map((record) => {
    const raw = record.fields?.[field];
    const declared = raw !== undefined;
    const targets = ids(raw);
    const seen = new Set();
    const edges = targets.map((target) => {
      const edge = { target, state: 'unresolved', reason: '', paths: (byId.get(target) ?? []).map((r) => r.path), cycle: false };
      if (seen.has(target)) return { ...edge, state: 'invalid', reason: 'duplicate edge' };
      seen.add(target);
      if (target === record.id) return { ...edge, state: 'invalid', reason: 'self edge' };
      const found = byId.get(target) ?? [];
      if (!found.length) return { ...edge, reason: 'no record declares this id' };
      if (found.length > 1) return { ...edge, state: 'ambiguous', reason: `${found.length} records declare this id` };
      const cls = classify(found[0].status, completion);
      if (cls === 'completing') return { ...edge, state: 'satisfied', reason: `'${found[0].status}' is a completing status` };
      if (cls === 'terminal') return { ...edge, state: 'terminal', reason: `'${found[0].status}' can never satisfy a prerequisite` };
      if (cls === 'unsupported') return { ...edge, state: 'unsupported', reason: `'${found[0].status}' has no declared completion meaning` };
      return { ...edge, state: 'unsatisfied', reason: `'${found[0].status}' is not a completing status` };
    });
    return { id: record.id || null, path: record.path, status: record.status, declared, edges };
  });
  // Cycles over edges that resolve to exactly one record. A cycle is structurally invalid whatever
  // the statuses say, so every edge on it is marked, including one that read as satisfied.
  const cycles = [];
  const unique = new Map(explained.filter((r) => r.id && (byId.get(r.id)?.length ?? 0) === 1).map((r) => [r.id, r]));
  const colour = new Map();
  const walk = (id, stack) => {
    colour.set(id, 'grey');
    stack.push(id);
    for (const edge of unique.get(id)?.edges ?? []) {
      if (!unique.has(edge.target) || edge.target === id) continue;
      const c = colour.get(edge.target);
      if (c === 'grey') cycles.push([...stack.slice(stack.indexOf(edge.target)), edge.target]);
      else if (!c) walk(edge.target, stack);
    }
    stack.pop();
    colour.set(id, 'black');
  };
  for (const id of unique.keys()) if (!colour.has(id)) walk(id, []);
  for (const cycle of cycles)
    for (let i = 0; i < cycle.length - 1; i++) {
      const edge = unique.get(cycle[i]).edges.find((e) => e.target === cycle[i + 1]);
      if (edge) Object.assign(edge, { state: 'invalid', reason: `cycle ${cycle.join(' → ')}`, cycle: true });
    }
  const counts = {};
  for (const r of explained) for (const e of r.edges) counts[e.state] = (counts[e.state] ?? 0) + 1;
  return {
    field,
    completion,
    records: explained,
    undeclared: explained.filter((r) => !r.declared).length,
    cycles,
    counts,
    unsupportedStatuses: [...new Set(records.map((r) => r.status).filter((s) => classify(s, completion) === 'unsupported'))],
    meaning:
      'A satisfied edge says the named record is in a completing status. It does not say the work may proceed, has priority or was adequately planned; an undeclared record is not declared, not ready.',
  };
}

/**
 * Explicit session references only: lines of the form `active-items: WI-1, WI-2`. Prose mentions are
 * counted so a reader can see why the handoff still names something, but they are never references.
 */
export function explainSessionReferences(sessionText, records, options = {}) {
  const completion = options.completion ?? DEFAULT_COMPLETION;
  const pattern = options.idPattern ?? /\b[A-Z][A-Z0-9]{0,11}-\d+\b/g;
  const byId = new Map();
  for (const record of records) if (record.id) byId.set(record.id, [...(byId.get(record.id) ?? []), record]);
  const text = sessionText.replace(/\r\n?/g, '\n');
  const declared = [];
  for (const match of text.matchAll(ACTIVE_LINE))
    for (const id of match[1].split(/[,\s]+/).filter(Boolean)) declared.push(id);
  const references = [...new Set(declared)].map((id) => {
    const found = byId.get(id) ?? [];
    if (!found.length) return { id, state: 'unresolved', status: null, paths: [], reason: 'no record declares this id' };
    if (found.length > 1) return { id, state: 'ambiguous', status: null, paths: found.map((r) => r.path), reason: `${found.length} records declare this id` };
    const record = found[0];
    const cls = classify(record.status, completion);
    const base = { id, status: record.status, paths: [record.path] };
    if (cls === 'completing' || cls === 'terminal') return { ...base, state: 'contradiction', reason: `declared active while recorded '${record.status}' (${cls})` };
    if (cls === 'active') return { ...base, state: 'consistent', reason: `recorded '${record.status}' is an active status` };
    if (cls === 'inactive') return { ...base, state: 'inconsistent', reason: `declared active while recorded '${record.status}' (not started)` };
    return { ...base, state: 'unsupported', reason: `'${record.status}' has no declared completion meaning` };
  });
  const declaredSet = new Set(declared);
  const withoutLines = text.replace(ACTIVE_LINE, '');
  const mentioned = [...new Set(withoutLines.match(pattern) ?? [])].filter((id) => !declaredSet.has(id) && byId.has(id));
  return {
    declared: declared.length > 0,
    references,
    contradictions: references.filter((r) => r.state === 'contradiction').map((r) => r.id),
    mentioned,
    meaning:
      'Only an `active-items:` line is a reference. Mentions in prose are listed for the reader and never compared, gated or aged; the narrative handoff keeps its judgment boundary.',
  };
}
