import { buildPrompt, defaultTask, WORK_TASKS } from './prompts.js';

const $ = (id) => document.getElementById(id);
const state = {
  data: null,
  view: 'work',
  search: '',
  status: 'all',
  type: 'all',
  archive: 'live',
  kind: 'items',
  group: false,
  page: 0,
  surface: 'all',
  gateMode: 'runs',
  sort: 'updated',
  direction: 'desc',
  limits: false,
  unresolved: false,
  unknown: false,
  moduleState: 'all',
  diagnosticKind: 'all',
  resultFilter: 'all',
  agentKind: 'skills',
  groupPages: {},
  diagnostics: null,
  busy: false,
  job: null,
  jobs: [],
};
const PAGE = 50;
const viewMemory = new Map();
const viewKeys = [
  'search',
  'status',
  'type',
  'archive',
  'kind',
  'group',
  'page',
  'surface',
  'gateMode',
  'sort',
  'direction',
  'limits',
  'unresolved',
  'unknown',
  'moduleState',
  'diagnosticKind',
  'resultFilter',
  'agentKind',
  'groupPages',
];
const defaultView = Object.fromEntries(viewKeys.map((key) => [key, state[key]]));
function navigate(view) {
  if (!state.data) return;
  viewMemory.set(state.view, {
    ...Object.fromEntries(viewKeys.map((key) => [key, state[key]])),
    scroll: $('main').scrollTop,
  });
  Object.assign(state, defaultView, viewMemory.get(view) || {}, { view });
  if ($('detail').open) $('detail').close();
  render();
  $('main').scrollTop = viewMemory.get(view)?.scroll || 0;
  $('main').focus({ preventScroll: true });
}
const fragment = location.hash.slice(1);
history.replaceState(null, '', location.pathname);
let token = /^[\w-]{43}$/.test(fragment) ? fragment : '';
try {
  if (token) sessionStorage.setItem('rungs-access', token);
  else token = sessionStorage.getItem('rungs-access') || '';
} catch {
  /* memory access remains available */
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || (value === false && !key.startsWith('aria-'))) continue;
    if (key === 'text') node.textContent = String(value);
    else if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, key.startsWith('aria-') ? String(value) : value === true ? '' : String(value));
  }
  node.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined));
  return node;
}
const btn = (label, action, cls = '', attrs = {}) =>
  el('button', { type: 'button', class: cls, onclick: action, ...attrs }, label);
const replace = (node, ...children) =>
  node.replaceChildren(
    ...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false),
  );
const badge = (value) =>
  el('span', {
    class: `badge ${String(value).replace(/[^\w-]/g, '')}`,
    text: String(value),
  });
const text = (value) =>
  value === undefined || value === null ? 'Not recorded' : typeof value === 'string' ? value : JSON.stringify(value);
const date = (value) => (value && !Number.isNaN(Date.parse(value)) ? new Date(value).toLocaleString() : text(value));
let observedGeneration = null;
function evidenceAge(result) {
  return el('p', {
    class: 'muted subtle',
    'data-generation': result.generation,
    'data-inconsistent': String(!!result.changed),
    role: 'status',
  });
}
function markEvidence() {
  document.querySelectorAll('[data-generation]').forEach((node) => {
    const matches =
      observedGeneration && node.dataset.generation === observedGeneration && node.dataset.inconsistent !== 'true';
    node.textContent = `Source generation ${node.dataset.generation.slice(0, 12)}. ${matches ? 'Matches the latest observed files; external inputs are not certified.' : 'Historical or unverified source; refresh and request a new pass before acting.'}`;
  });
}
const notice = (message) => {
  $('notice').textContent = message;
  $('notice').hidden = false;
  clearTimeout(notice.timer);
  notice.timer = setTimeout(() => {
    $('notice').hidden = true;
  }, 5000);
};
async function api(path, body) {
  const response = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error?.message || `Request failed (${response.status}).`);
  return value;
}
async function action(work) {
  try {
    await work();
  } catch (error) {
    notice(error.message);
  }
}
/**
 * Write text to the clipboard and say what actually happened. The asynchronous API can be absent
 * or refused (permissions, insecure context, a hidden document); the fallback selects the text in
 * the given field so the operator can copy it by hand, and the report never claims success it
 * did not observe.
 */
async function copyText(value, field) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error('the clipboard API is unavailable in this browser context');
    await navigator.clipboard.writeText(value);
    return { ok: true, message: 'Copied to the clipboard.' };
  } catch (error) {
    if (field) {
      field.focus();
      field.select();
      let selected = false;
      try {
        selected = document.execCommand?.('copy') === true;
      } catch {
        /* the legacy path is optional */
      }
      if (selected) return { ok: true, message: 'Copied using the selection fallback.' };
      return {
        ok: false,
        message: `Not copied: ${String(error.message).replace(/\.$/, '')}. The text is selected; press Ctrl+C or Cmd+C to copy it manually.`,
      };
    }
    return { ok: false, message: `Not copied: ${String(error.message).replace(/\.$/, '')}.` };
  }
}
function copy(value) {
  void copyText(value).then((result) => notice(result.message));
}
function sourceButton(path, label = path, line) {
  return btn(
    label,
    () => {
      void action(() => openSource(path, line));
    },
    'link',
  );
}
function sourceRow(path, line) {
  return el(
    'div',
    { class: 'source-row' },
    sourceButton(path, `${path}${line ? `:${line}` : ''}`, line),
    btn('Copy path', () => copy(path), 'quiet'),
  );
}
function issuesBox(issues, heading = 'Some information could not be read') {
  if (!issues?.length) return null;
  return el(
    'div',
    { class: 'callout' },
    el('strong', { text: heading }),
    el(
      'ul',
      {},
      issues.map((i) => el('li', {}, typeof i === 'string' ? i : `${i.path}: ${i.message}`)),
    ),
  );
}
function empty(title, message, extra) {
  return el('div', { class: 'empty' }, el('h2', { text: title }), el('p', { text: message }), extra);
}
function heading(title, description, actions) {
  return el(
    'div',
    { class: 'page-heading' },
    el('div', {}, el('h1', { text: title }), el('p', { text: description })),
    actions && el('div', { class: 'heading-actions' }, actions),
  );
}
function grid(entries) {
  return el(
    'dl',
    { class: 'details-grid' },
    entries.map(([key, value]) => [el('dt', { text: key }), el('dd', {}, value instanceof Node ? value : text(value))]),
  );
}
function table(headers, rows) {
  return el(
    'div',
    { class: 'table-wrap' },
    el(
      'table',
      {},
      el(
        'thead',
        {},
        el(
          'tr',
          {},
          headers.map((header) => (typeof header === 'string' ? el('th', { scope: 'col', text: header }) : header)),
        ),
      ),
      el('tbody', {}, rows),
    ),
  );
}
function tabs(options, active, set) {
  return el(
    'div',
    { class: 'tabs', role: 'group', 'aria-label': 'Display' },
    options.map(([key, title]) =>
      btn(
        title,
        () => {
          set(key);
          state.page = 0;
          render();
        },
        key === active ? 'active' : '',
        { 'aria-pressed': key === active },
      ),
    ),
  );
}
function select(id, label, values, chosen, change) {
  const node = el(
    'select',
    {
      id,
      'aria-label': label,
      onchange: (event) => {
        change(event.target.value);
        state.page = 0;
        render();
      },
    },
    values.map(([value, title]) => el('option', { value, text: title })),
  );
  node.value = chosen;
  return el('label', {}, label, node);
}
function searchBox() {
  return el('input', {
    id: 'search',
    type: 'search',
    value: state.search,
    'aria-label': 'Search this view',
    placeholder: 'Search ids, titles or evidence…',
    oninput: (event) => {
      state.search = event.target.value;
      state.page = 0;
      render();
    },
  });
}
function matches(value) {
  return !state.search || value.toLowerCase().includes(state.search.toLowerCase());
}
function pageRows(rows) {
  state.page = Math.min(state.page, Math.max(0, Math.ceil(rows.length / PAGE) - 1));
  return rows.slice(state.page * PAGE, (state.page + 1) * PAGE);
}
function pagination(count) {
  return el(
    'div',
    { class: 'pagination' },
    el('span', {
      text: count ? `${state.page * PAGE + 1}–${Math.min((state.page + 1) * PAGE, count)} of ${count}` : '0 records',
    }),
    btn(
      'Previous',
      () => {
        state.page--;
        render();
      },
      '',
      { disabled: state.page === 0 },
    ),
    btn(
      'Next',
      () => {
        state.page++;
        render();
      },
      '',
      { disabled: (state.page + 1) * PAGE >= count },
    ),
  );
}

let detailFocus;
let evidenceStack = [];
let selectedRecord;
const wideEvidence = matchMedia('(min-width: 1100px)');
function updateSelection() {
  document
    .querySelectorAll('[data-record]')
    .forEach((row) => row.classList.toggle('selected', row.dataset.record === selectedRecord));
}
function recordRow(key, open, ...children) {
  return el(
    'tr',
    {
      'data-record': key,
      tabindex: '0',
      onclick: (event) => {
        if (!event.target.closest('button, a')) {
          event.currentTarget.focus();
          open();
        }
      },
      onkeydown: (event) => {
        if (event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) {
          event.preventDefault();
          open();
        }
      },
    },
    children,
  );
}
function displayEvidence() {
  const entry = evidenceStack.at(-1);
  if (!entry) return;
  $('detail-title').textContent = entry.title;
  replace($('detail-content'), entry.nodes);
  $('detail-content').scrollTop = entry.scroll;
  $('back-detail').disabled = evidenceStack.length < 2;
  replace(
    $('breadcrumbs'),
    evidenceStack.map((item, index) =>
      btn(item.title, () => backEvidence(index), 'link', {
        disabled: index === evidenceStack.length - 1,
        ...(index === evidenceStack.length - 1 ? { 'aria-current': 'location' } : {}),
      }),
    ),
  );
  markEvidence();
  updateSelection();
}
function backEvidence(index = evidenceStack.length - 2) {
  if (index < 0) return;
  evidenceStack = evidenceStack.slice(0, index + 1);
  displayEvidence();
  const focus = evidenceStack.at(-1).focus;
  if (focus?.isConnected) focus.focus({ preventScroll: true });
  else $('close-detail').focus({ preventScroll: true });
}
// Bounded local timing probes for the fixture walkthrough; never sent or persisted.
function recordRender(node, started) {
  node.dataset.renderCommitMs = (performance.now() - started).toFixed(2);
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      node.dataset.renderFrameMs = (performance.now() - started).toFixed(2);
    }),
  );
}
function showDetail(title, children, started = performance.now()) {
  const nested = $('detail').open && $('detail').contains(document.activeElement);
  if (!nested) {
    detailFocus = document.activeElement;
    selectedRecord = detailFocus?.closest('[data-record]')?.dataset.record;
    evidenceStack = [];
  } else if (evidenceStack.length) {
    const previous = evidenceStack.at(-1);
    previous.nodes = [...$('detail-content').childNodes];
    previous.scroll = $('detail-content').scrollTop;
    previous.focus = document.activeElement;
  }
  const wrapper = el('div', {}, children);
  const headings = [...wrapper.querySelectorAll('.document h2, .document h3, .document h4')];
  if (headings.length) {
    const outline = el(
      'details',
      { class: 'outline' },
      el('summary', { text: 'On this page' }),
      el(
        'nav',
        { 'aria-label': 'Document outline' },
        headings.map((node) =>
          btn(
            node.textContent,
            () => {
              node.tabIndex = -1;
              node.scrollIntoView({ block: 'start' });
              node.focus({ preventScroll: true });
            },
            'link',
          ),
        ),
      ),
    );
    wrapper.prepend(outline);
  }
  evidenceStack.push({ title, nodes: [...wrapper.childNodes], scroll: 0 });
  if (evidenceStack.length > 20) {
    evidenceStack.shift();
    notice('Keeping the latest 20 evidence steps.');
  }
  displayEvidence();
  if (!$('detail').open) wideEvidence.matches ? $('detail').show() : $('detail').showModal();
  $('detail-content').scrollTop = 0;
  $('workbench').classList.add('has-detail');
  $('close-detail').focus({ preventScroll: true });
  recordRender($('detail'), started);
}
$('back-detail').onclick = () => backEvidence();
$('close-detail').onclick = () => $('detail').close();
$('detail').addEventListener('close', () => {
  if ($('detail').open) return; // A breakpoint change closes and immediately reopens the same evidence.
  $('workbench').classList.remove('has-detail');
  evidenceStack = [];
  selectedRecord = null;
  updateSelection();
  if (detailFocus?.isConnected) detailFocus.focus();
  else $('main').focus({ preventScroll: true });
});
wideEvidence.addEventListener('change', () => {
  if (!$('detail').open) return;
  const focus = document.activeElement;
  $('detail').close();
  wideEvidence.matches ? $('detail').show() : $('detail').showModal();
  if (focus?.isConnected) focus.focus({ preventScroll: true });
});

// Render a small, inert Markdown subset. All repository text enters through text nodes, never HTML.
function inline(value, links = []) {
  const nodes = [];
  const pattern = /(`[^`\n]+`|\*\*[^*\n]+\*\*|(?<!!)\[[^\]\n]*\]\((?:<[^>\n]+>|[^)\s]+)(?:\s+"[^"]*")?\))/g;
  let start = 0;
  for (const match of value.matchAll(pattern)) {
    nodes.push(value.slice(start, match.index));
    const part = match[0];
    if (part.startsWith('`')) nodes.push(el('code', { text: part.slice(1, -1) }));
    else if (part.startsWith('**')) nodes.push(el('strong', { text: part.slice(2, -2) }));
    else {
      const parsed = /^\[([^\]]*)\]\((<[^>]+>|[^)\s]+)/.exec(part);
      const label = parsed?.[1] || part,
        target = parsed?.[2]?.replace(/^<|>$/g, '') || '';
      const known = links.find((link) => link.target === target);
      if (known?.path && known.exists) nodes.push(sourceButton(known.path, label, known.line));
      else if (/^https?:\/\//i.test(target))
        nodes.push(
          el('a', {
            href: target,
            target: '_blank',
            rel: 'noopener noreferrer',
            text: label,
          }),
        );
      else
        nodes.push(
          el('span', {
            text: label,
            title: known?.exists === false ? `Unresolved: ${target}` : target,
          }),
        );
    }
    start = match.index + part.length;
  }
  nodes.push(value.slice(start));
  return nodes;
}
const cells = (line) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replaceAll('\\|', '|'));
function markdown(value, links = []) {
  const content = el('div', { class: 'document' });
  const lines = value.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    if (/^\s*(```|~~~)/.test(line)) {
      const delimiter = line.trim().slice(0, 3),
        code = [];
      while (++i < lines.length && !lines[i].trimStart().startsWith(delimiter)) code.push(lines[i]);
      content.append(el('pre', {}, el('code', { text: code.join('\n') })));
      continue;
    }
    const headingMatch = /^(#{1,6})\s+(.+)/.exec(line);
    if (headingMatch) {
      content.append(el(`h${Math.min(4, Math.max(2, headingMatch[1].length))}`, {}, inline(headingMatch[2], links)));
      continue;
    }
    if (/^\s*\|/.test(line) && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] || '')) {
      const heads = cells(line),
        rows = [];
      i++;
      while (/^\s*\|/.test(lines[i + 1] || ''))
        rows.push(
          el(
            'tr',
            {},
            cells(lines[++i]).map((cell) => el('td', {}, inline(cell, links))),
          ),
        );
      const wrapper = table(heads, rows);
      wrapper.className = 'doc-table';
      content.append(wrapper);
      continue;
    }
    if (/^\s*[-*]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line),
        items = [];
      let current = line;
      do {
        const prose = [current.replace(/^\s*(?:[-*]|\d+\.)\s+/, '')];
        while (lines[i + 1]?.trim() && !/^\s*(?:#|>|[-*]\s|\d+\.\s|```|~~~|\|)/.test(lines[i + 1]))
          prose.push(lines[++i].trim());
        items.push(el('li', {}, inline(prose.join(' '), links)));
        if (!/^\s*(?:[-*]|\d+\.)\s+/.test(lines[i + 1] || '')) break;
        current = lines[++i];
      } while (true);
      content.append(el(ordered ? 'ol' : 'ul', ordered ? { start: Number(line.trim().match(/^\d+/)[0]) } : {}, items));
      continue;
    }
    if (/^>\s?/.test(line)) {
      content.append(el('blockquote', {}, inline(line.replace(/^>\s?/, ''), links)));
      continue;
    }
    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      content.append(el('hr'));
      continue;
    }
    const paragraph = [line];
    while (lines[i + 1]?.trim() && !/^\s*(?:#|>|[-*]\s|\d+\.\s|```|~~~|\|)/.test(lines[i + 1]))
      paragraph.push(lines[++i]);
    content.append(el('p', {}, inline(paragraph.join('\n'), links)));
  }
  return content;
}

async function openSource(path, line) {
  const source = await api(`/api/source?path=${encodeURIComponent(path)}`);
  const raw = el('pre', {
    class: 'raw-source',
    tabindex: '0',
    text: source.text,
  });
  let target;
  if (Number.isInteger(line) && line > 0) {
    const lines = source.text.split('\n');
    if (line <= lines.length) {
      target = el('mark', {
        text: lines[line - 1] || ' ',
        'aria-label': `Line ${line}`,
      });
      raw.classList.add('has-line');
      replace(
        raw,
        el('span', {
          class: 'source-part',
          text: lines.slice(0, line - 1).join('\n') + (line > 1 ? '\n' : ''),
        }),
        target,
        el('span', {
          class: 'source-part',
          text: lines.slice(line).join('\n'),
        }),
      );
    }
  }
  showDetail(`${path.split('/').at(-1)}${line ? `:${line}` : ''}`, [
    sourceRow(path, line),
    source.state === 'absent'
      ? empty('Source is absent', 'The file is no longer present. Refresh the repository to update its references.')
      : null,
    source.state === 'partial'
      ? issuesBox(['Source changed during the read or exceeds the 8 MiB preview limit. This is not the complete file.'])
      : null,
    el(
      'div',
      { class: 'inline-controls' },
      btn('Copy text', () => copy(source.text)),
      el('span', {
        class: 'muted subtle',
        text: `${source.bytes.toLocaleString()} bytes${line ? `; requested line ${line}` : ''}`,
      }),
    ),
    raw,
    source.links?.length
      ? el(
          'details',
          {},
          el('summary', { text: 'Links in this source' }),
          el(
            'ul',
            {},
            source.links.map((link) => el('li', {}, inline(`[${link.label}](${link.target})`, source.links))),
          ),
        )
      : null,
  ]);
  if (target)
    requestAnimationFrame(() => {
      raw.scrollTop = Math.max(0, target.offsetTop - raw.offsetTop - 50);
    });
}
// Prompt handoffs. The context is assembled from the displayed snapshot only; the prompt module
// never sees the token, the raw snapshot, the ledger or the export.
function promptContext(extra = {}) {
  const data = state.data;
  return {
    name: data.name,
    root: data.root,
    git: data.git,
    capturedAt: data.capturedAt,
    generation: data.generation,
    toolVersion: data.toolVersion,
    pin: data.install.pin,
    consistent: data.consistent,
    observedGeneration,
    board: data.work.board,
    backlogReadme: data.work.backlogRoot && data.sources.includes(`${data.work.backlogRoot}/README.md`) ? `${data.work.backlogRoot}/README.md` : null,
    skills: data.agent?.skills,
    instructions: data.agent?.instructions?.present,
    ...extra,
  };
}
function checkbox(label, checked, change) {
  const input = el('input', { type: 'checkbox', onchange: (event) => change(event.target.checked) });
  input.checked = checked;
  return el('label', { class: 'check' }, input, label);
}
function promptButton(kind, record, extra) {
  return btn('Copy prompt', () => openPrompt(kind, record, extra), 'quiet', {
    title: 'Preview an editable prompt for your coding agent; nothing runs',
  });
}
function openPrompt(kind, record, extra = {}) {
  const options = { context: '', skill: '' };
  if (kind === 'work') options.task = defaultTask(record.status);
  const status = el('p', { class: 'muted subtle', role: 'status' });
  const area = el('textarea', {
    class: 'prompt-text',
    id: 'prompt-text',
    'aria-label': 'Prompt text; edit before copying',
    spellcheck: 'false',
    rows: '22',
  });
  let dirty = false;
  area.oninput = () => {
    dirty = true;
    regenerate.disabled = false;
    status.textContent = 'Edited by hand. Changing an option no longer replaces the text; use Regenerate to rebuild it.';
  };
  const regenerate = btn('Regenerate from options', () => generate(true), '', { disabled: true });
  function generate(force = false) {
    if (dirty && !force) {
      status.textContent = 'Option changed; the edited text was kept. Use Regenerate to rebuild it.';
      return;
    }
    try {
      area.value = buildPrompt(kind, record, promptContext(extra), options);
      dirty = false;
      regenerate.disabled = true;
      status.textContent = `${area.value.length.toLocaleString()} characters. Review and edit before copying; copying runs nothing.`;
    } catch (error) {
      area.value = '';
      status.textContent = error.message;
    }
  }
  const controls = [];
  if (kind === 'work') {
    const chooser = el(
      'select',
      { id: 'prompt-task', 'aria-label': 'Task' },
      el('option', { value: '', text: options.task ? 'Select a task' : 'Select a task (status has no agreed task)' }),
      Object.entries(WORK_TASKS).map(([key, spec]) => el('option', { value: key, text: spec.title })),
    );
    chooser.value = options.task ?? '';
    chooser.onchange = () => {
      options.task = chooser.value || null;
      generate();
    };
    controls.push(el('label', {}, 'Task', chooser));
    controls.push(checkbox('Include body excerpt', false, (value) => ((options.includeBody = value), generate())));
  }
  if (kind === 'gate') {
    controls.push(checkbox('Include findings (first 50)', false, (value) => ((options.includeFindings = value), generate())));
    if (extra.job?.output) controls.push(checkbox('Include command output tail', false, (value) => ((options.includeOutput = value), generate())));
  }
  if (kind === 'finding') controls.push(checkbox('Include complete row cells', false, (value) => ((options.includeCells = value), generate())));
  if (kind === 'module') controls.push(checkbox('Include complete detection evidence', false, (value) => ((options.includeDetection = value), generate())));
  if (kind === 'skill') {
    controls.push(checkbox('Include skill body excerpt', false, (value) => ((options.includeBody = value), generate())));
    const items = (state.data.work.items || []).filter((doc) => !doc.archived);
    const work = el(
      'select',
      { id: 'prompt-work', 'aria-label': 'Work context' },
      el('option', { value: '', text: 'No work item selected' }),
      items.map((doc) => el('option', { value: doc.path, text: `${doc.id || doc.path} · ${doc.title}`.slice(0, 120) })),
    );
    work.onchange = () => {
      options.work = items.find((doc) => doc.path === work.value) || null;
      generate();
    };
    controls.push(el('label', {}, 'Work context', work));
  }
  const skills = (state.data.agent?.skills?.skills || []).filter((skill) => skill.state !== 'absent');
  if (kind !== 'skill' && skills.length) {
    const chooser = el(
      'select',
      { id: 'prompt-skill', 'aria-label': 'Procedure' },
      el('option', { value: '', text: 'No procedure selected' }),
      skills.map((skill) => el('option', { value: skill.path, text: `${skill.name} · ${skill.path}` })),
    );
    chooser.onchange = () => {
      options.skill = chooser.value;
      generate();
    };
    controls.push(el('label', {}, 'Procedure', chooser));
  }
  const contextField = el('textarea', {
    id: 'prompt-context',
    class: 'prompt-context',
    rows: '3',
    'aria-label': 'Operator context added to the prompt',
    placeholder: 'Optional: what you want done, in your words. Added under “Operator context”.',
  });
  contextField.oninput = () => {
    options.context = contextField.value;
    generate();
  };
  const copyButton = btn(
    'Copy prompt',
    () => {
      void copyText(area.value, area).then((result) => {
        status.textContent = result.message;
        notice(result.message);
      });
    },
    'primary',
  );
  showDetail(`Prompt · ${record.id || record.name || record.gate?.id || 'evidence'}`, [
    el('p', {
      class: 'muted',
      text: 'Generated locally from the captured evidence and the options below. Nothing is sent anywhere, no agent runs and no repository record changes when you copy.',
    }),
    el('div', { class: 'prompt-options' }, controls),
    el('label', { class: 'stacked' }, 'Operator context', contextField),
    area,
    el('div', { class: 'inline-controls' }, copyButton, regenerate),
    status,
  ]);
  generate();
}
function openWork(doc) {
  const started = performance.now();
  const refs = doc.references.map((ref) =>
    ref.paths.length === 1
      ? btn(`${ref.id} (${ref.kind})`, () => {
          const found = [...state.data.work.items, ...state.data.work.decisions].find(
            (item) => item.path === ref.paths[0],
          );
          if (found) openWork(found);
          else {
            const target = /^(.*?):(\d+)$/.exec(ref.paths[0]);
            void action(() => openSource(target ? target[1] : ref.paths[0], target ? Number(target[2]) : undefined));
          }
        })
      : el('span', {
          class: 'badge unknown',
          text: `${ref.id}: ${ref.paths.length ? 'ambiguous' : 'unresolved'}`,
        }),
  );
  showDetail(
    doc.id || 'Work record',
    [
      evidenceAge({
        generation: state.data.generation,
        changed: !state.data.consistent,
      }),
      el(
        'div',
        { class: 'tag-row' },
        badge(doc.status),
        badge(doc.type),
        doc.archived ? badge('archived') : null,
        promptButton('work', doc),
      ),
      el('h2', { class: 'detail-title', text: doc.title }),
      sourceRow(doc.path),
      issuesBox(doc.issues),
      grid([
        ['Declared branch', doc.fields.branch || 'Not declared'],
        ['Observed branch', doc.branchFact?.message || 'No branch observation requested.'],
        ['Created', doc.fields.created ?? doc.fields.date],
        ['Updated', doc.fields.updated],
      ]),
      refs.length
        ? el('section', {}, el('h3', { text: 'References' }), el('div', { class: 'reference-list' }, refs))
        : null,
      markdown(doc.body, doc.links),
      el(
        'details',
        {},
        el('summary', { text: 'All declared fields' }),
        el('pre', { text: JSON.stringify(doc.fields, null, 2) }),
      ),
    ],
    started,
  );
}
function openFinding(row) {
  showDetail(row.id || 'Finding', [
    evidenceAge({
      generation: state.data.generation,
      changed: !state.data.consistent,
    }),
    el('div', { class: 'tag-row' }, badge(row.section), promptButton('finding', row)),
    sourceRow(row.path, row.line),
    ...Object.entries(row.cells).map(([key, value]) =>
      el('section', { class: 'section-block' }, el('h3', { text: key }), markdown(value, row.links)),
    ),
  ]);
}

const recognizedStatuses = new Set([
  'proposed',
  'accepted',
  'planned',
  'in_progress',
  'review',
  'done',
  'rejected',
  'deferred',
  'superseded',
  'deprecated',
]);
function filterToggle(key, label) {
  return btn(
    label,
    () => {
      state[key] = !state[key];
      state.page = 0;
      state.groupPages = {};
      render();
    },
    '',
    { 'aria-pressed': state[key] },
  );
}
function sortHeader(key, label) {
  const active = state.sort === key;
  return el(
    'th',
    {
      scope: 'col',
      'aria-sort': active ? (state.direction === 'asc' ? 'ascending' : 'descending') : 'none',
    },
    btn(`${label} ${active ? (state.direction === 'asc' ? '↑' : '↓') : '↕'}`, () => {
      state.direction = active && state.direction === 'asc' ? 'desc' : 'asc';
      state.sort = key;
      state.page = 0;
      render();
    }),
  );
}
function workTable(records) {
  return table(
    [
      sortHeader('id', 'ID'),
      sortHeader('title', 'Title'),
      sortHeader('status', 'Declared status'),
      sortHeader('type', 'Type'),
      sortHeader('updated', 'Updated'),
      'References · limits',
    ],
    records.map((doc) =>
      recordRow(
        doc.path,
        () => openWork(doc),
        el('td', { class: 'id', text: doc.id || 'Unrecognized id' }),
        el(
          'td',
          { class: 'work-title' },
          btn(doc.title, () => openWork(doc), 'link'),
        ),
        el(
          'td',
          {},
          badge(doc.status),
          !recognizedStatuses.has(doc.status)
            ? el('span', {
                class: 'secondary',
                text: 'Unknown status; shown literally',
              })
            : null,
        ),
        el('td', { text: doc.type }),
        el('td', {
          class: 'id',
          text: doc.fields.updated || doc.fields.date || '—',
        }),
        el(
          'td',
          { class: 'subtle' },
          `${doc.references.length} refs`,
          doc.references.some((ref) => ref.paths.length !== 1)
            ? el('span', { class: 'secondary' }, badge('unresolved'))
            : null,
          doc.issues.length ? el('span', { class: 'secondary', text: 'Read limitations' }) : null,
        ),
      ),
    ),
  );
}

function workView() {
  const work = state.data.work;
  const content = [
    heading(
      'Work',
      'Declared records from the repository. Status is authored, not computed.',
      btn('Preview archive', () => {
        void action(() => preview('archive'));
      }),
    ),
    tabs(
      [
        ['items', 'Work items'],
        ['findings', 'Findings'],
        ['decisions', 'Decisions'],
      ],
      state.kind,
      (kind) => {
        state.kind = kind;
        state.status = 'all';
        state.type = 'all';
        state.search = '';
      },
    ),
  ];
  if (work.state === 'error')
    return [
      ...content,
      issuesBox(work.issues),
      empty(
        'Work records unavailable',
        'Inspect the install record to resolve the configured paths.',
        sourceRow('.ai/rungs.toml'),
      ),
    ];
  content.push(issuesBox(work.issues));
  const convention = state.data.install.modules.find(
    (mod) => mod.name === (state.kind === 'decisions' ? 'adr' : state.kind === 'findings' ? 'findings' : 'backlog'),
  );
  if (convention?.detection.paradigm)
    content.push(
      el(
        'div',
        { class: 'callout' },
        `This repository uses ${convention.detection.paradigm.id}. These records are not a conversion of that tracker. `,
        btn('Inspect tracking evidence', () => openModule(convention), 'link'),
      ),
    );
  if (state.kind === 'findings') {
    const rows = work.findings.value || [];
    const sections = [...new Set(rows.map((row) => row.section))];
    content.push(
      el(
        'div',
        { class: 'toolbar' },
        searchBox(),
        select('status', 'Section', [['all', 'All sections'], ...sections.map((s) => [s, s])], state.status, (v) => {
          state.status = v;
        }),
      ),
    );
    content.push(issuesBox(work.findings.issues));
    const filtered = rows.filter(
      (row) => (state.status === 'all' || row.section === state.status) && matches(Object.values(row.cells).join(' ')),
    );
    content.push(
      filtered.length
        ? table(
            ['Finding', 'Section', 'Evidence'],
            pageRows(filtered).map((row) =>
              recordRow(
                `${row.path}:${row.line}`,
                () => openFinding(row),
                el(
                  'td',
                  { class: 'work-title' },
                  el('span', { class: 'id', text: row.id }),
                  btn(
                    row.cells.What || row.cells.Title || row.cells.Observation || row.id || 'Inspect row',
                    () => openFinding(row),
                    'link',
                  ),
                ),
                el('td', {}, badge(row.section)),
                el('td', {}, sourceButton(row.path, `Line ${row.line}`, row.line)),
              ),
            ),
          )
        : empty(
            'No matching findings',
            work.findings.state === 'absent'
              ? 'No findings register at the configured path.'
              : 'Change the filter or inspect the register source.',
          ),
    );
    if (work.findings.source) content.push(sourceRow(work.findings.source));
    content.push(pagination(filtered.length));
    return content;
  }
  const records = state.kind === 'decisions' ? work.decisions : work.items;
  const statuses = [...new Set(records.map((doc) => doc.status))].sort(),
    types = [...new Set(records.map((doc) => doc.type))].sort();
  content.push(
    el(
      'div',
      { class: 'toolbar' },
      searchBox(),
      select('status', 'Status', [['all', 'All statuses'], ...statuses.map((s) => [s, s])], state.status, (v) => {
        state.status = v;
      }),
      state.kind === 'items'
        ? select(
            'archive',
            'Location',
            [
              ['live', 'Live items'],
              ['all', 'Live + archive'],
              ['archive', 'Archived'],
            ],
            state.archive,
            (v) => {
              state.archive = v;
            },
          )
        : null,
      select('type', 'Type', [['all', 'All types'], ...types.map((s) => [s, s])], state.type, (v) => {
        state.type = v;
      }),
      filterToggle('limits', 'Read limitations'),
      filterToggle('unresolved', 'Unresolved references'),
      filterToggle('unknown', 'Unknown status'),
      state.kind === 'items'
        ? btn(
            state.group ? 'Show table' : 'Group by status',
            () => {
              state.group = !state.group;
              render();
            },
            'quiet',
            { 'aria-pressed': state.group },
          )
        : null,
    ),
  );
  const filtered = records
    .filter(
      (doc) =>
        (state.kind !== 'items' || state.archive === 'all' || doc.archived === (state.archive === 'archive')) &&
        (state.status === 'all' || doc.status === state.status) &&
        (state.type === 'all' || doc.type === state.type) &&
        (!state.limits || doc.issues.length > 0) &&
        (!state.unresolved || doc.references.some((ref) => ref.paths.length !== 1)) &&
        (!state.unknown || !recognizedStatuses.has(doc.status)) &&
        matches(`${doc.id} ${doc.title} ${doc.status} ${doc.body}`),
    )
    .sort((a, b) => {
      const left = state.sort === 'updated' ? a.fields.updated || a.fields.date || '' : a[state.sort] || '';
      const right = state.sort === 'updated' ? b.fields.updated || b.fields.date || '' : b[state.sort] || '';
      const order = String(left).localeCompare(String(right), undefined, {
        numeric: true,
      });
      return (state.direction === 'desc' ? -order : order) || a.path.localeCompare(b.path);
    });
  const shown = pageRows(filtered);
  content.push(
    el('div', {
      class: 'result-count',
      text: `${filtered.length} ${state.kind === 'items' ? 'work items' : 'decisions'}; status comes from each record`,
    }),
  );
  if (!filtered.length)
    content.push(
      empty(
        'No matching records',
        records.length
          ? 'Change the filters to see other work.'
          : 'No supported records at the configured path. Installation detection may show a different tracking convention.',
        work.board ? sourceRow(work.board) : null,
      ),
    );
  else if (state.group && state.kind === 'items') {
    content.push(
      el(
        'div',
        { class: 'group-grid' },
        [...new Set(filtered.map((doc) => doc.status))].map((status) => {
          const group = filtered.filter((doc) => doc.status === status);
          const page = Math.min(state.groupPages[status] || 0, Math.max(0, Math.ceil(group.length / PAGE) - 1));
          return el(
            'section',
            { class: 'work-group' },
            el('h3', {}, status, el('span', { text: `${group.length} records in filtered group` })),
            workTable(group.slice(page * PAGE, (page + 1) * PAGE)),
            el(
              'div',
              { class: 'pagination' },
              el('span', {
                text: `${page * PAGE + 1}–${Math.min((page + 1) * PAGE, group.length)} of ${group.length} · ${PAGE} per group page`,
              }),
              btn(
                'Previous',
                () => {
                  state.groupPages = {
                    ...state.groupPages,
                    [status]: page - 1,
                  };
                  render();
                },
                '',
                { disabled: page === 0 },
              ),
              btn(
                'Next',
                () => {
                  state.groupPages = {
                    ...state.groupPages,
                    [status]: page + 1,
                  };
                  render();
                },
                '',
                { disabled: (page + 1) * PAGE >= group.length },
              ),
            ),
          );
        }),
      ),
    );
  } else content.push(workTable(shown));
  if (!state.group || state.kind !== 'items') content.push(pagination(filtered.length));
  if (work.session)
    content.push(
      el(
        'div',
        { class: 'section-block' },
        el('p', {
          class: 'muted subtle',
          text: 'Session state is an authored handoff; it does not determine the statuses above.',
        }),
        sourceRow(work.session),
      ),
    );
  return content;
}

function openModule(mod) {
  const detection = mod.detection;
  const groups = detection.ours ? Object.entries(detection.ours).filter(([, value]) => Array.isArray(value)) : [];
  showDetail(mod.name, [
    evidenceAge({
      generation: state.data.generation,
      changed: !state.data.consistent,
    }),
    el('div', { class: 'tag-row' }, badge(detection.state), mod.installed || detection.error ? promptButton('module', mod) : null),
    el('h2', { class: 'detail-title', text: mod.summary || mod.name }),
    grid([
      ['Bundle version', mod.version],
      ['Installed version', mod.installed?.version],
      ['Rung', mod.rung],
      ['Requires', mod.requires?.join(', ') || 'None'],
      ['Install state', mod.installed?.state],
    ]),
    detection.error ? issuesBox([detection.error]) : null,
    ...groups.map(([name, paths]) =>
      el(
        'section',
        { class: 'section-block' },
        el('h3', { text: `${name} (${paths.length})` }),
        el(
          'ul',
          {},
          paths.map((path) => el('li', {}, sourceButton(path))),
        ),
      ),
    ),
    ...(detection.matchedPaths?.map((match) =>
      el(
        'section',
        { class: 'section-block' },
        el('h3', { text: `${match.pattern} (${match.count})` }),
        el(
          'ul',
          {},
          match.sample.map((path) => el('li', {}, sourceButton(path))),
        ),
      ),
    ) || []),
    detection.paradigm
      ? issuesBox(
          [`${detection.paradigm.id}: ${detection.paradigm.note || 'This repository uses a different convention.'}`],
          'Different tracking convention',
        )
      : null,
    ...(detection.paradigm?.matched ?? []).map((path) => sourceRow(path)),
    ...(detection.adoptable ?? []).map((match) =>
      el(
        'section',
        { class: 'section-block' },
        el('h3', { text: `Adopted ${match.kind} (${match.count})` }),
        el('p', { text: match.note || 'Existing repository authority.' }),
        ...match.sample.map((path) => sourceRow(path)),
      ),
    ),
    el('h3', { text: 'Parameters' }),
    el('pre', { text: JSON.stringify(mod.params || {}, null, 2) }),
    el('h3', { text: 'Provenance and maintenance' }),
    el('p', {
      text: mod.provenance?.incident || mod.provenance?.rationale || 'No bundled provenance available.',
    }),
    grid([
      ['Origin', mod.provenance?.kind],
      ['Sources', mod.provenance?.sources?.join(', ')],
      ['Patterns', mod.provenance?.patterns?.join(', ')],
      [
        'Threshold',
        mod.threshold
          ? `${mod.threshold.minimum}+ ${mod.threshold.metric}`
          : 'No admission threshold declared; ongoing document and rule maintenance still belongs to the repository.',
      ],
    ]),
    el(
      'details',
      {},
      el('summary', { text: 'Complete detection evidence' }),
      el('pre', { text: JSON.stringify(detection, null, 2) }),
    ),
  ]);
}
function moduleDifferences(mod) {
  if (!mod.detection.ours) return '—';
  const values = ['diverged', 'missing', 'stale', 'kept'].filter((key) => mod.detection.ours[key]?.length);
  return values.length
    ? values.map((key) => el('div', { text: `${mod.detection.ours[key].length} ${key}` }))
    : 'None reported';
}
function repositoryView() {
  const { install, scan, toolVersion } = state.data;
  const installed = install.modules.filter((mod) => mod.installed).length;
  return [
    heading('Installation', 'Compare what the repository records with the CLI bundle you are running.', [
      btn('Preview upgrade', () => {
        void action(() => preview('upgrade'));
      }),
    ]),
    el(
      'div',
      { class: 'installation-summary' },
      ...[
        ['Executing CLI', toolVersion],
        ['Repository pin', install.pin.version || install.pin.state],
        ['Installed modules', `${installed} recorded`],
      ].map(([key, value]) => el('dl', {}, el('dt', { text: key }), el('dd', { text: value }))),
    ),
    el('p', { class: 'muted', text: install.pin.reason }),
    issuesBox(install.record.issues),
    issuesBox(install.issues),
    issuesBox(scan.issues, 'The scan is incomplete'),
    sourceRow('.ai/rungs.toml'),
    el(
      'div',
      { class: 'toolbar' },
      searchBox(),
      select(
        'module-state',
        'State',
        [
          ['all', 'All states'],
          ...[...new Set(install.modules.map((mod) => mod.detection.state))].map((value) => [value, value]),
        ],
        state.moduleState,
        (value) => {
          state.moduleState = value;
        },
      ),
    ),
    table(
      ['Module', 'Ownership', 'Observed presence', 'Differences', 'Installed / bundle', 'Rung'],
      install.modules
        .filter(
          (mod) =>
            (state.moduleState === 'all' || mod.detection.state === state.moduleState) &&
            matches(`${mod.name} ${mod.summary} ${mod.detection.state}`),
        )
        .map((mod) =>
          recordRow(
            `module:${mod.name}`,
            () => openModule(mod),
            el(
              'td',
              { class: 'work-title' },
              btn(mod.name, () => openModule(mod), 'link'),
              el('span', {
                class: 'secondary',
                text: mod.summary || 'Module unavailable in this bundle',
              }),
            ),
            el('td', {
              text: mod.installed
                ? `Recorded · ${mod.installed.state || 'installed'}`
                : mod.detection.state === 'theirs'
                  ? 'Repository convention'
                  : 'Not recorded',
            }),
            el(
              'td',
              {},
              el('span', {
                text:
                  {
                    'ours-current': 'Files match record',
                    'ours-diverged': 'Files differ from record',
                    theirs: 'Existing equivalent',
                    paradigm: 'Different convention',
                    absent: 'Not detected',
                    unknown: 'Cannot determine',
                  }[mod.detection.state] || 'Unrecognized state',
              }),
              el('span', { class: 'secondary' }, badge(mod.detection.state)),
            ),
            el('td', { class: 'subtle' }, moduleDifferences(mod)),
            el('td', {
              class: 'subtle',
              text: `${mod.installed?.version || '—'} / ${mod.version || '—'}`,
            }),
            el('td', { text: mod.rung ?? '—' }),
          ),
        ),
    ),
    el(
      'section',
      { class: 'section-block' },
      el('h2', { text: 'Harnesses and rendering' }),
      el('p', {
        text: install.record.value?.harnesses?.join(', ') || 'No harnesses recorded.',
      }),
      sourceRow('.ai/render-report.md'),
      issuesBox(install.report.issues),
      install.report.value
        ? markdown(install.report.value.text, install.report.value.links)
        : el('p', {
            class: 'muted',
            text: 'No readable render report is present.',
          }),
    ),
    el(
      'section',
      { class: 'section-block' },
      el('h2', { text: 'Install journal' }),
      install.journal.state === 'absent'
        ? el('p', {
            class: 'muted',
            text: 'No interrupted-install journal is present.',
          })
        : [
            issuesBox(install.journal.issues),
            el('pre', {
              text: JSON.stringify(install.journal.value || {}, null, 2),
            }),
            el('p', {
              class: 'muted',
              text: 'Inspect the journal and use the CLI to resume the recorded module set. This view never resumes an install.',
            }),
            sourceRow(install.journal.source),
          ],
    ),
  ];
}
async function preview(operation) {
  notice(`Reading ${operation} preview…`);
  const result = await api('/api/preview', { operation });
  const summary =
    operation === 'upgrade'
      ? table(
          ['Module', 'Version', 'File', 'Observed state'],
          result.value.flatMap((mod) =>
            mod.files.map((file) =>
              el(
                'tr',
                {},
                el('td', { text: mod.module }),
                el('td', { text: `${mod.from} → ${mod.to}` }),
                el('td', { class: 'id', text: file.rel }),
                el('td', {}, badge(file.state)),
              ),
            ),
          ),
        )
      : table(
          ['Work item', 'From', 'To'],
          (result.value.moves || []).map((move) =>
            el(
              'tr',
              {},
              el('td', { text: move.id }),
              el('td', { class: 'id', text: move.from }),
              el('td', { class: 'id', text: move.to }),
            ),
          ),
        );
  showDetail(`${operation === 'upgrade' ? 'Upgrade' : 'Archive'} preview`, [
    evidenceAge(result),
    el('p', { text: result.coverage }),
    result.changed ? issuesBox(['The repository changed while this preview was read. Refresh before acting.']) : null,
    summary,
    operation === 'archive'
      ? el('p', {
          text: `${result.value.moves?.length || 0} proposed moves. Inspect the full plan for held items and link rewrites.`,
        })
      : null,
    el(
      'details',
      {},
      el('summary', { text: 'Complete planner result' }),
      el('pre', { text: JSON.stringify(result.value, null, 2) }),
    ),
    el('h3', { text: 'Continue in the CLI' }),
    el('p', { class: 'muted subtle', text: result.handoff.shell }),
    el('pre', { text: result.handoff.command }),
    btn('Copy command', () => copy(result.handoff.command)),
  ]);
}

function findingLocation(finding) {
  const match = /^line (\d+):/.exec(finding.message);
  return finding.file ? sourceRow(finding.file, match ? Number(match[1]) : undefined) : null;
}
function findingEvidence(findings) {
  const wrapper = el('div');
  let page = 0;
  function draw() {
    const focused = wrapper.contains(document.activeElement) ? document.activeElement.textContent : null;
    replace(
      wrapper,
      el(
        'div',
        { class: 'pagination' },
        el('span', {
          text: `${page * PAGE + 1}–${Math.min((page + 1) * PAGE, findings.length)} of ${findings.length} findings`,
        }),
        btn(
          'Previous findings',
          () => {
            page--;
            draw();
          },
          '',
          { disabled: page === 0 },
        ),
        btn(
          'Next findings',
          () => {
            page++;
            draw();
          },
          '',
          { disabled: (page + 1) * PAGE >= findings.length },
        ),
      ),
      findings
        .slice(page * PAGE, (page + 1) * PAGE)
        .map((finding) =>
          el('section', { class: 'section-block' }, el('pre', { text: finding.message }), findingLocation(finding)),
        ),
    );
    if (focused) {
      const controls = [...wrapper.querySelectorAll('.pagination button:not(:disabled)')];
      (controls.find((button) => button.textContent === focused) || controls[0])?.focus({ preventScroll: true });
    }
  }
  draw();
  return wrapper;
}
function openGate(gate, run) {
  const mod = state.data.install.modules.find((mod) => mod.name === gate.module);
  showDetail(gate.id, [
    evidenceAge(
      run && state.job
        ? state.job.result || state.job.plan
        : {
            generation: state.data.generation,
            changed: !state.data.consistent,
          },
    ),
    el(
      'div',
      { class: 'tag-row' },
      badge(gate.executionSurface || 'runner'),
      badge(run?.status || gate.implementation || 'not run'),
      promptButton(
        'gate',
        { gate, run },
        run && state.job
          ? {
              job: state.job,
              runGeneration: state.job.result?.generation || state.job.plan?.generation,
              runChanged: !!state.job.result?.changed,
            }
          : {},
      ),
    ),
    el('h2', { class: 'detail-title', text: gate.id }),
    el('p', { text: gate.why || 'No rationale recorded.' }),
    sourceRow('.ai/gates.toml'),
    grid([
      ['Tier', gate.tier || 'Untiered'],
      ['Engine', gate.engine],
      ['Module', gate.module],
      ['Trigger', gate.trigger],
      ['Matcher', gate.matcher],
    ]),
    gate.command
      ? [el('h3', { text: 'Repository command' }), el('pre', { class: 'gate-command', text: gate.command })]
      : null,
    mod?.provenance
      ? el('p', {
          class: 'muted subtle',
          text: mod.provenance.incident || mod.provenance.rationale,
        })
      : null,
    run
      ? [
          el('h3', { text: 'Recorded result in this session' }),
          grid([
            ['Status', badge(run.status)],
            ['Duration', run.ms === undefined ? 'Not recorded' : `${run.ms} ms`],
            ['Examined', run.examined],
          ]),
          run.findings.length
            ? findingEvidence(run.findings)
            : el('p', {
                text: 'No findings in this result. Scope is limited to what this invocation examined.',
              }),
        ]
      : el('p', {
          class: 'muted',
          text:
            gate.executionSurface === 'hook'
              ? 'This check is triggered by the harness; it is not part of a runner tier.'
              : gate.executionSurface === 'explain'
                ? 'This detector reports evidence through Diagnostics; it does not enforce a verdict.'
                : 'No result for this gate in the selected session run.',
        }),
  ]);
}
function budgetText(value) {
  if (!value) return 'Budget evidence unavailable.';
  if (value.state === 'report')
    return `${value.tier}: median ${value.medianMs} ms, max ${value.maxMs} ms across ${value.runs} recorded runs; budget ${value.budgetMs} ms (${value.over} overruns).`;
  if (value.state === 'too-short')
    return `${value.usable} usable runs; ${value.needed} needed for a budget report. ${value.unreadable} unreadable rows.`;
  return (
    {
      disabled: 'The repository has disabled its ledger.',
      absent: 'No local ledger is present.',
      'no-budget': 'No duration budget is configured.',
    }[value.state] || text(value)
  );
}
function gatesView() {
  const gates = state.data.gates,
    registry = gates.registry.value;
  const actions = [
    btn(
      'Review check plan',
      () => {
        void action(prepareChecks);
      },
      'primary',
    ),
  ];
  const content = [
    heading('Gates', 'Session runs, declarations and the local ledger are distinct evidence.', actions),
    issuesBox(gates.registry.issues),
    tabs(
      [
        ['runs', 'Session runs'],
        ['registry', 'Declarations'],
        ['history', 'Historical ledger'],
      ],
      state.gateMode,
      (mode) => {
        state.gateMode = mode;
        state.search = '';
      },
    ),
    el('p', { class: 'muted subtle', text: budgetText(gates.budget.value) }),
    issuesBox(gates.budget.issues),
  ];
  if (state.gateMode === 'runs') {
    content.push(
      el('p', {
        class: 'muted subtle',
        text: `${state.jobs.length} of 8 retained runs in this launch. Reviewing a plan runs nothing; Run checks starts the selected operation.`,
      }),
    );
    content.push(el('div', { id: 'job-slot' }));
    if (!state.job)
      content.push(
        empty(
          'No session runs yet',
          'Review the current check plan to inspect its selection and execution authority, then run it explicitly.',
        ),
      );
    return content;
  }
  if (state.gateMode === 'history') {
    content.push(
      el('p', {
        class: 'muted',
        text: `Historical rows captured ${date(state.data.capturedAt)}. They contain no current-tree fingerprint or complete findings.`,
      }),
      issuesBox(gates.ledger.issues),
      el('div', { class: 'toolbar' }, searchBox()),
    );
    const rows = [...(gates.ledger.value?.records || [])]
      .reverse()
      .filter((row) => row.value?.kind !== 'run' && matches(JSON.stringify(row.value)));
    content.push(
      rows.length
        ? table(
            ['Gate', 'Recorded status', 'When', 'Duration', 'Source'],
            pageRows(rows).map((row) =>
              el(
                'tr',
                {},
                el('td', { class: 'id', text: row.value?.id || 'Unknown row' }),
                el('td', {}, badge(row.value?.status || 'unknown')),
                el('td', {
                  class: 'subtle',
                  text: date(row.value?.run || row.value?.at),
                }),
                el('td', {
                  text: typeof row.value?.ms === 'number' ? `${row.value.ms} ms` : 'Unknown',
                }),
                el('td', {}, sourceButton('.ai/.gate-ledger.jsonl', `Line ${row.line}`, row.line)),
              ),
            ),
          )
        : empty(
            'No matching history',
            'Run checks explicitly to produce new local observations. Existing legacy or unreadable rows remain available in the ledger source.',
          ),
    );
    content.push(pagination(rows.length));
    return content;
  }
  content.push(
    el(
      'div',
      { class: 'toolbar' },
      searchBox(),
      select(
        'surface',
        'Surface',
        [
          ['all', 'All surfaces'],
          ['runner', 'Runner checks'],
          ['hook', 'Lifecycle hooks'],
          ['explain', 'Explain only'],
        ],
        state.surface,
        (v) => {
          state.surface = v;
        },
      ),
    ),
  );
  const rows = (registry?.gates || []).filter(
    (gate) =>
      (state.surface === 'all' || gate.executionSurface === state.surface) &&
      matches(`${gate.id} ${gate.why} ${gate.module} ${gate.engine} ${gate.command}`),
  );
  content.push(
    el('p', {
      class: 'result-count',
      text: state.job
        ? `Results from selected session run (${state.job.status}); historical results do not establish current validity.`
        : `${rows.length} declarations. No check runs automatically.`,
    }),
  );
  const runs = new Map((state.job?.runs || []).map((run) => [run.id, run]));
  content.push(
    rows.length
      ? table(
          ['Gate', 'Surface', 'Tier', 'Selected run'],
          pageRows(rows).map((gate) =>
            recordRow(
              `gate:${gate.id}`,
              () => openGate(gate, runs.get(gate.id)),
              el(
                'td',
                { class: 'work-title' },
                btn(gate.id, () => openGate(gate, runs.get(gate.id)), 'link'),
                el('span', {
                  class: 'secondary',
                  text: (gate.why || gate.command || gate.engine || 'No rationale recorded').slice(0, 160),
                }),
              ),
              el('td', {}, badge(gate.executionSurface)),
              el('td', { class: 'subtle', text: gate.tier || 'Untiered' }),
              el(
                'td',
                {},
                badge(
                  runs.get(gate.id)?.status ||
                    (gate.executionSurface !== 'runner'
                      ? gate.executionSurface
                      : state.job && !state.job.plan.gates.some((selected) => selected.id === gate.id)
                        ? 'not selected'
                        : gate.implementation === 'unimplemented'
                          ? 'unimplemented'
                          : 'not run'),
                ),
              ),
            ),
          ),
        )
      : empty(
          'No matching gates',
          registry ? 'Change the filter or inspect the registry.' : 'No readable gate registry at .ai/gates.toml.',
          sourceRow('.ai/gates.toml'),
        ),
  );
  content.push(pagination(rows.length));
  return content;
}
async function prepareChecks() {
  const tiers = state.data.gates.registry.value?.runner?.tiers || [];
  const chooser = el(
    'select',
    { id: 'check-tier', 'aria-label': 'Check tier' },
    el('option', { value: '', text: 'Default: all runner checks' }),
    tiers.map((tier) => el('option', { value: tier, text: `${tier} and lower levels` })),
  );
  const result = el('div');
  let serial = 0;
  async function load() {
    const current = ++serial;
    result.replaceChildren(el('p', { class: 'muted', text: 'Resolving the current operation…' }));
    try {
      const plan = await api('/api/check-plan', {
        tier: chooser.value || null,
      });
      if (serial !== current) return;
      replace(
        result,
        grid([
          ['Repository', plan.root],
          ['CLI version', plan.toolVersion],
          ['Repository pin', plan.pin.version || plan.pin.state],
          ['Selected gates', plan.gates.length],
          ['Source generation', plan.generation.slice(0, 12)],
          ['Prepared', date(plan.capturedAt)],
        ]),
        el('div', { class: 'callout' }, plan.authority),
        issuesBox(plan.reasons, 'Check execution is unavailable'),
        table(
          ['Gate', 'Operation'],
          plan.gates.map((gate) =>
            el(
              'tr',
              {},
              el('td', { class: 'id', text: gate.id }),
              el(
                'td',
                {},
                el('code', {
                  text: gate.command || `Declared engine: ${gate.engine || 'unimplemented'}`,
                }),
              ),
            ),
          ),
        ),
        el(
          'div',
          { class: 'inline-controls' },
          btn(
            'Run checks',
            () => {
              void action(async () => {
                const job = await api('/api/jobs', { planId: plan.id });
                state.job = job;
                state.jobs.push({
                  id: job.id,
                  status: job.status,
                  startedAt: job.startedAt,
                });
                $('detail').close();
                navigate('gates');
                state.gateMode = 'runs';
                render();
                renderJob();
                pollJob(job.id);
              });
            },
            'primary',
            { disabled: !plan.allowed || state.job?.status === 'running' },
          ),
          btn('Copy CLI command', () => copy(plan.handoff.command)),
        ),
        el('p', {
          class: 'muted subtle',
          text: 'This plan expires after five minutes and is checked again against the files before execution.',
        }),
      );
    } catch (error) {
      if (serial === current) result.replaceChildren(issuesBox([error.message]));
    }
  }
  chooser.onchange = load;
  showDetail('Check plan', [
    el('p', { text: 'Review the selected operation, then run it explicitly.' }),
    el('div', { class: 'inline-controls' }, chooser),
    result,
  ]);
  await load();
}

function diagnosticsView() {
  const content = [
    heading(
      'Diagnostics',
      'Run the existing detectors explicitly, then inspect their evidence and scope.',
      btn(
        state.busy ? 'Reading…' : 'Run diagnostics',
        () => {
          void action(async () => {
            state.busy = true;
            render();
            try {
              state.diagnostics = await api('/api/diagnostics', {});
              state.page = 0;
            } finally {
              state.busy = false;
              render();
            }
          });
        },
        'primary',
        { disabled: state.busy },
      ),
    ),
  ];
  const result = state.diagnostics;
  if (!result)
    return [
      ...content,
      empty(
        'No diagnostic pass requested',
        'Opening this view does not execute detectors. A pass reports findings, skipped checks and the modules it could examine; it does not score this repository.',
      ),
    ];
  content.push(
    evidenceAge(result),
    el('p', {
      class: 'muted subtle',
      text: `Captured ${date(result.capturedAt)}. Scope: ${result.scope.join(', ') || 'no applicable modules'}.`,
    }),
    result.changed
      ? issuesBox(['Source changed during the pass. These results are not a consistent current snapshot.'])
      : null,
    el(
      'div',
      { class: 'toolbar' },
      searchBox(),
      select(
        'diagnostic-kind',
        'Kind',
        [
          ['all', 'All evidence'],
          ['observation', 'Observations · explain only'],
          ['problem', 'Reported problems'],
        ],
        state.diagnosticKind,
        (value) => {
          state.diagnosticKind = value;
        },
      ),
    ),
  );
  const rows = result.reported
    .flatMap((group) =>
      group.findings.map((finding) => ({
        ...finding,
        gate: group.gate,
        module: group.module,
        why: group.why,
        examined: group.examined,
        kind: group.surface === 'explain' ? 'observation' : 'problem',
      })),
    )
    .filter(
      (finding) =>
        (state.diagnosticKind === 'all' || finding.kind === state.diagnosticKind) &&
        matches(`${finding.gate} ${finding.file || ''} ${finding.message}`),
    );
  content.push(
    rows.length
      ? table(
          ['Kind', 'Evidence', 'Detector · scope'],
          pageRows(rows).map((finding) => {
            const open = () =>
              showDetail(finding.gate, [
                badge(finding.kind),
                evidenceAge(result),
                el('p', { class: 'muted', text: finding.why || '' }),
                el('pre', { text: finding.message }),
                findingLocation(finding),
                grid([
                  ['Module', finding.module],
                  ['Examined', finding.examined],
                ]),
                finding.kind === 'observation'
                  ? el('p', {
                      class: 'muted',
                      text: 'Explain-only observation. This detector does not enforce a verdict.',
                    })
                  : null,
              ]);
            return recordRow(
              `diagnostic:${finding.gate}:${finding.file || ''}:${finding.message}`,
              open,
              el('td', {}, badge(finding.kind)),
              el(
                'td',
                { class: 'work-title' },
                btn(finding.message.split('\n')[0].slice(0, 240), open, 'link'),
                finding.file ? el('span', { class: 'secondary' }, sourceButton(finding.file)) : null,
              ),
              el(
                'td',
                {},
                el('span', { class: 'id', text: finding.gate }),
                el('span', {
                  class: 'secondary',
                  text: `${finding.examined} examined · ${finding.module}`,
                }),
              ),
            );
          }),
        )
      : empty(
          'No matching findings reported',
          'This describes only the selected detector scope. Review skipped and errored detectors below.',
        ),
  );
  content.push(
    pagination(rows.length),
    el(
      'section',
      { class: 'section-block' },
      el('h2', { text: 'Skipped and errored detectors' }),
      el('p', {
        text: `${result.skipped.command} command declarations were skipped; diagnostics do not run repository commands.`,
      }),
      issuesBox(
        result.skipped.errored.map((error) => `${error.gate}: ${error.message}`),
        'Detector errors',
      ),
      grid([
        ['Unimplemented', result.skipped.unimplemented.join(', ') || 'None'],
        ['Undeclared applicability', result.skipped.undeclared.join(', ') || 'None'],
      ]),
      el(
        'details',
        {},
        el('summary', { text: 'Raw skip and error record' }),
        el('pre', { text: JSON.stringify(result.skipped, null, 2) }),
      ),
    ),
  );
  return content;
}

// Agent setup: inert inspection of what this repository holds for a coding agent.
const ownershipText = {
  managed: 'rungs-managed',
  kept: 'Kept (pre-existing at install)',
  local: 'Locally discovered',
  unknown: 'Ownership unknown',
};
function ownershipCell(record) {
  return el(
    'td',
    {},
    el('span', { text: ownershipText[record.ownership] || record.ownership }),
    el(
      'span',
      { class: 'secondary' },
      badge(record.ownership),
      record.module ? ` ${record.module}` : null,
      record.fileState ? badge(record.fileState) : null,
    ),
  );
}
const loadedNote = () =>
  el('p', {
    class: 'muted subtle',
    text: 'Present in this repository. Whether your running agent loaded any of it is not observed here.',
  });
function inventoryIntro(inventory) {
  return [issuesBox(inventory.issues), el('p', { class: 'muted subtle', text: inventory.scope })];
}
function openSkill(skill) {
  showDetail(skill.name, [
    evidenceAge({ generation: state.data.generation, changed: !state.data.consistent }),
    el(
      'div',
      { class: 'tag-row' },
      badge(skill.state),
      badge(skill.ownership),
      skill.configured ? null : badge('outside configured directory'),
      skill.state !== 'absent' ? promptButton('skill', skill) : null,
    ),
    el('h2', { class: 'detail-title', text: skill.name }),
    sourceRow(skill.path),
    issuesBox(skill.issues),
    grid([
      ['Directory', `${skill.directory}${skill.configured ? ' (configured)' : ' (not the configured skills directory)'}`],
      ['Ownership', `${ownershipText[skill.ownership] || skill.ownership}${skill.module ? ` · emitted by ${skill.module} · file ${skill.fileState}` : ''}`],
      ['Declared name', skill.fields.name],
      ['Extension fields', skill.extensionFields.length ? skill.extensionFields.map((key) => `${key}: ${text(skill.fields[key])}`).join(' · ') : 'None declared'],
      ['Extension opt-in', skill.extensionOptIns?.length ? `Bundled module(s) opting in for a skill of this name: ${skill.extensionOptIns.join(', ')}` : 'No bundled module opts in for this name'],
      ['Neighbours named', skill.neighbours.length ? skill.neighbours.join(', ') : 'None literally named in the description'],
      ['Size', `${skill.bytes.toLocaleString()} bytes`],
    ]),
    el('section', { class: 'section-block' }, el('h3', { text: 'Declared description' }), el('p', { text: skill.description || 'None declared.' })),
    skill.supporting.length
      ? el(
          'section',
          { class: 'section-block' },
          el('h3', { text: `Supporting files (${skill.supporting.length}${skill.supportingTruncated ? ', more not listed' : ''})` }),
          el('ul', {}, skill.supporting.map((path) => el('li', {}, sourceButton(path)))),
        )
      : null,
    skill.body ? markdown(skill.body, skill.links) : null,
    el('details', {}, el('summary', { text: 'All declared fields' }), el('pre', { text: JSON.stringify(skill.fields, null, 2) })),
  ]);
}
function openInstruction(doc) {
  showDetail(doc.path, [
    evidenceAge({ generation: state.data.generation, changed: !state.data.consistent }),
    el('div', { class: 'tag-row' }, badge(doc.state), badge(doc.ownership)),
    el('h2', { class: 'detail-title', text: doc.path }),
    doc.state !== 'absent' ? sourceRow(doc.path) : el('p', { class: 'muted', text: 'Absent from the repository.' }),
    issuesBox(doc.issues),
    grid([
      ['Ownership', `${ownershipText[doc.ownership] || doc.ownership}${doc.module ? ` · emitted by ${doc.module} · file ${doc.fileState}` : ''}`],
      ['Lines', doc.state === 'absent' ? '—' : doc.lines.toLocaleString()],
      ['Managed blocks', doc.blocks.length ? doc.blocks.join(', ') : 'None'],
      ['Bridge', doc.includesAgents === null ? 'Not applicable' : doc.includesAgents ? '`@AGENTS.md` include line present' : 'No `@AGENTS.md` include line'],
    ]),
    el('p', { class: 'muted subtle', text: 'Which document a harness reads first is not inferred; each is shown as present or absent.' }),
  ]);
}
function openRule(rule) {
  showDetail(rule.file, [
    evidenceAge({ generation: state.data.generation, changed: !state.data.consistent }),
    el('div', { class: 'tag-row' }, badge(rule.state), badge(rule.ownership), badge(rule.enforcement || 'undeclared')),
    el('h2', { class: 'detail-title', text: rule.file }),
    sourceRow(rule.path),
    issuesBox(rule.issues),
    grid([
      ['Description', rule.description || 'Not declared'],
      ['Paths', rule.paths.length ? rule.paths.join(' · ') : 'None declared'],
      ['Enforcement', `${rule.enforcement || 'undeclared'} (declared; not verified here)`],
      ['Ownership', `${ownershipText[rule.ownership] || rule.ownership}${rule.module ? ` · emitted by ${rule.module} · file ${rule.fileState}` : ''}`],
    ]),
    el('h3', { text: 'Rendered destinations' }),
    rule.renderings.length
      ? table(
          ['Harness', 'Destination', 'State', 'Dropped / degraded'],
          rule.renderings.map((r) =>
            el(
              'tr',
              {},
              el('td', { text: r.harness }),
              el('td', {}, r.target ? sourceButton(r.target) : el('span', { class: 'muted', text: 'Not emitted' })),
              el('td', {}, badge(r.state)),
              el('td', { class: 'subtle', text: r.note || (r.dropped.length ? r.dropped.join(', ') : '—') }),
            ),
          ),
        )
      : el('p', { class: 'muted', text: 'No destinations computed: the rule is unsupported or no harness set is recorded.' }),
    sourceRow('.ai/render-report.md'),
  ]);
}
function openHook(hook) {
  showDetail(hook.id, [
    evidenceAge({ generation: state.data.generation, changed: !state.data.consistent }),
    el('div', { class: 'tag-row' }, badge('hook'), badge('managed')),
    el('h2', { class: 'detail-title', text: hook.id }),
    el('p', { text: hook.why || 'No rationale recorded.' }),
    sourceRow('.ai/gates.toml'),
    grid([
      ['Trigger', `${hook.trigger}${hook.event ? ` → ${hook.event}` : ' (no harness event known)'}`],
      ['Matcher', hook.matcher || 'None (every tool)'],
      ['Engine', `${hook.engine || 'none'}${hook.engine ? (hook.hookEngine ? ' (hook engine)' : ' (not a hook engine)') : ''}`],
      ['Table', hook.table || 'None'],
      ['Module', hook.module || 'Not declared'],
      ['Execution surface', 'Harness lifecycle hook; runs the repository launcher, never the runner tier'],
      ['Launcher', hook.launcher ? '.ai/rungs.mjs present' : 'No .ai/rungs.mjs; the command below cannot resolve'],
    ]),
    el('h3', { text: 'Command the harness would run' }),
    el('pre', { class: 'gate-command', text: hook.command }),
    el('h3', { text: 'Emission per recorded harness' }),
    hook.emission.length
      ? table(
          ['Harness', 'Target', 'State'],
          hook.emission.map((e) =>
            el('tr', {}, el('td', { text: e.harness }), el('td', {}, e.target ? sourceButton(e.target) : '—'), el('td', { class: 'subtle', text: e.degraded || 'Emitted' })),
          ),
        )
      : el('p', { class: 'muted', text: 'No harness set recorded; emission not computed.' }),
  ]);
}
function openHookEntry(entry) {
  showDetail(`${entry.event} hook`, [
    evidenceAge({ generation: state.data.generation, changed: !state.data.consistent }),
    el('div', { class: 'tag-row' }, badge(entry.event), badge(entry.ownership)),
    el('h2', { class: 'detail-title', text: entry.command }),
    sourceRow(entry.file),
    grid([
      ['Event', entry.event],
      ['Matcher', entry.matcher || 'None (every tool)'],
      ['Type', entry.type],
      ['Ownership', entry.gate ? `rungs-managed · declared gate ${entry.gate}` : 'Locally discovered; no declared gate uses this command'],
      ['Execution surface', 'Claude Code lifecycle hook, if this settings file is loaded by the running harness'],
    ]),
    entry.files.length
      ? el('section', { class: 'section-block' }, el('h3', { text: 'Repository files the command names' }), el('ul', {}, entry.files.map((path) => el('li', {}, sourceButton(path)))))
      : el('p', { class: 'muted subtle', text: 'The command names no repository file that the scan found.' }),
  ]);
}

function agentView() {
  const agent = state.data.agent;
  const content = [
    heading('Agent setup', 'Skills, instructions, scoped rules and hooks present in this repository.'),
    tabs(
      [
        ['skills', 'Skills'],
        ['instructions', 'Instructions'],
        ['rules', 'Rules'],
        ['hooks', 'Hooks'],
      ],
      state.agentKind,
      (kind) => {
        state.agentKind = kind;
        state.search = '';
      },
    ),
    loadedNote(),
  ];
  if (!agent) return [...content, empty('Agent setup unavailable', 'This snapshot carries no agent section; refresh.')];
  if (state.agentKind === 'skills') {
    const inv = agent.skills;
    content.push(...inventoryIntro(inv), el('div', { class: 'toolbar' }, searchBox()));
    const rows = inv.skills.filter((s) => matches(`${s.name} ${s.description} ${s.path} ${s.ownership}`));
    content.push(
      el('p', { class: 'result-count', text: `${rows.length} skills · configured directory ${inv.configuredDirectory}${inv.emissionDirectory !== inv.configuredDirectory ? ` · module skills emit to ${inv.emissionDirectory}` : ''}` }),
      rows.length
        ? table(
            ['Skill', 'Ownership', 'Read state', 'Declared', 'Neighbours named'],
            rows.map((skill) =>
              recordRow(
                `skill:${skill.path}`,
                () => openSkill(skill),
                el('td', { class: 'work-title' }, btn(skill.name, () => openSkill(skill), 'link'), el('span', { class: 'secondary', text: skill.path })),
                ownershipCell(skill),
                el('td', {}, badge(skill.state), skill.configured ? null : el('span', { class: 'secondary', text: 'Outside configured directory' })),
                el('td', { class: 'subtle', text: skill.extensionFields.length ? `spec + ${skill.extensionFields.join(', ')}` : skill.state === 'absent' ? '—' : 'spec fields only' }),
                el('td', { class: 'subtle', text: skill.neighbours.join(', ') || '—' }),
              ),
            ),
          )
        : empty('No skills found', `No SKILL.md under ${inv.directories.join(' or ')}.`),
    );
    return content;
  }
  if (state.agentKind === 'instructions') {
    const inv = agent.instructions;
    content.push(...inventoryIntro(inv));
    content.push(
      table(
        ['Document', 'Present', 'Ownership', 'Lines', 'Managed blocks', 'Bridge'],
        inv.documents.map((doc) =>
          recordRow(
            `instruction:${doc.path}`,
            () => openInstruction(doc),
            el('td', { class: 'work-title' }, btn(doc.path, () => openInstruction(doc), 'link')),
            el('td', {}, badge(doc.state)),
            ownershipCell(doc),
            el('td', { class: 'id', text: doc.state === 'absent' ? '—' : String(doc.lines) }),
            el('td', { class: 'subtle', text: doc.blocks.join(', ') || '—' }),
            el('td', { class: 'subtle', text: doc.includesAgents === null ? '—' : doc.includesAgents ? '@AGENTS.md include' : 'no include line' }),
          ),
        ),
      ),
    );
    return content;
  }
  if (state.agentKind === 'rules') {
    const inv = agent.rules;
    content.push(...inventoryIntro(inv), el('div', { class: 'toolbar' }, searchBox()));
    const rows = inv.rules.filter((r) => matches(`${r.file} ${r.description} ${r.paths.join(' ')} ${r.enforcement}`));
    content.push(
      el('p', { class: 'result-count', text: `${rows.length} rule sources · harnesses ${inv.harnesses.join(', ') || 'none recorded'}` }),
      rows.length
        ? table(
            ['Rule', 'Scope', 'Enforcement', 'Ownership', 'Renderings'],
            rows.map((rule) =>
              recordRow(
                `rule:${rule.path}`,
                () => openRule(rule),
                el('td', { class: 'work-title' }, btn(rule.file, () => openRule(rule), 'link'), el('span', { class: 'secondary', text: rule.description.slice(0, 140) })),
                el('td', { class: 'subtle', text: rule.paths.join(' · ') || '—' }),
                el('td', {}, badge(rule.enforcement || 'undeclared')),
                ownershipCell(rule),
                el('td', {}, rule.renderings.length ? rule.renderings.map((r) => el('div', {}, `${r.harness}: `, badge(r.state))) : badge(rule.state)),
              ),
            ),
          )
        : empty('No rule sources', 'No .ai/rules/*.md files were found.', sourceRow('.ai/render-report.md')),
    );
    return content;
  }
  const inv = agent.hooks;
  content.push(...inventoryIntro(inv));
  content.push(
    el('h2', { class: 'section-heading', text: 'Declared hook gates' }),
    inv.declared.length
      ? table(
          ['Gate', 'Trigger', 'Matcher', 'Engine', 'Emission'],
          inv.declared.map((hook) =>
            recordRow(
              `hook:${hook.id}`,
              () => openHook(hook),
              el('td', { class: 'work-title' }, btn(hook.id, () => openHook(hook), 'link'), el('span', { class: 'secondary', text: hook.command })),
              el('td', { class: 'subtle', text: `${hook.trigger}${hook.event ? ` → ${hook.event}` : ''}` }),
              el('td', { class: 'id', text: hook.matcher || '—' }),
              el('td', { class: 'subtle', text: hook.engine || '—' }),
              el('td', {}, hook.emission.length ? hook.emission.map((e) => el('div', {}, `${e.harness}: `, badge(e.target ? 'emitted' : 'not emitted'))) : badge('not computed')),
            ),
          ),
        )
      : el('p', { class: 'muted', text: 'No gate in the registry declares a lifecycle trigger.' }),
    el('h2', { class: 'section-heading', text: 'Harness settings hooks' }),
    ...inv.settings.map((file) =>
      el(
        'section',
        { class: 'section-block' },
        sourceRow(file.path),
        issuesBox(file.issues),
        file.state === 'absent'
          ? el('p', { class: 'muted', text: 'Absent.' })
          : file.entries.length
            ? table(
                ['Event', 'Matcher', 'Command', 'Ownership', 'Named files'],
                file.entries.map((entry, at) =>
                  recordRow(
                    `hookentry:${file.path}:${at}`,
                    () => openHookEntry(entry),
                    el('td', {}, badge(entry.event)),
                    el('td', { class: 'id', text: entry.matcher || '—' }),
                    el('td', { class: 'work-title' }, btn(entry.command, () => openHookEntry(entry), 'link')),
                    el('td', {}, badge(entry.ownership), entry.gate ? el('span', { class: 'secondary', text: entry.gate }) : null),
                    el('td', { class: 'subtle', text: entry.files.join(', ') || '—' }),
                  ),
                ),
              )
            : el('p', { class: 'muted', text: file.state === 'ok' ? 'Readable; no command hooks declared.' : 'Unreadable; see the issues above.' }),
      ),
    ),
  );
  return content;
}

function render() {
  const started = performance.now();
  if (!state.data) return;
  const active = document.activeElement,
    id = active?.id,
    selection = active instanceof HTMLInputElement ? active.selectionStart : null;
  document.querySelectorAll('[data-view]').forEach((button) => {
    if (button.dataset.view === state.view) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  const views = {
    work: workView,
    repository: repositoryView,
    gates: gatesView,
    agent: agentView,
    diagnostics: diagnosticsView,
  };
  const jobRegion = $('job-region');
  $('main').replaceChildren(...views[state.view]().flat(Infinity).filter(Boolean));
  if ($('job-slot')) $('job-slot').append(jobRegion);
  else $('workbench').after(jobRegion);
  renderJob();
  updateSelection();
  markEvidence();
  if (id && $(id) && (!active?.closest('#detail') || !$('detail').open)) {
    $(id).focus({ preventScroll: true });
    if (selection !== null && $(id) instanceof HTMLInputElement) $(id).setSelectionRange(selection, selection);
  }
  recordRender($('main'), started);
}
function renderJob() {
  const area = $('job-region'),
    job = state.job;
  area.hidden = !job || state.view !== 'gates' || state.gateMode !== 'runs';
  if (area.hidden) return;
  const outputOpen = area.querySelector('[data-output]')?.open || false;
  const chooser = el(
    'select',
    {
      id: 'session-run',
      'aria-label': 'Session run',
      onchange: (event) => {
        void action(async () => {
          state.job = await api(`/api/jobs/${event.target.value}`);
          state.resultFilter = 'all';
          renderJob();
          render();
          if (state.job.status === 'running') pollJob(state.job.id);
        });
      },
    },
    state.jobs.map((run) =>
      el('option', {
        value: run.id,
        text: `${date(run.startedAt)} (${run.status})`,
      }),
    ),
  );
  chooser.value = job.id;
  const registry = state.data?.gates.registry.value?.gates || [];
  const recorded = new Map(job.runs.map((run) => [run.id, run]));
  const selected = new Set(job.plan.gates.map((gate) => gate.id));
  const rows = [
    ...job.runs,
    ...job.plan.gates
      .filter((gate) => !recorded.has(gate.id))
      .map((gate) => ({
        ...gate,
        status: job.currentGate === gate.id ? 'running' : 'not run',
        findings: [],
      })),
    ...registry
      .filter((gate) => gate.executionSurface === 'runner' && !selected.has(gate.id))
      .map((gate) => ({ ...gate, status: 'not selected', findings: [] })),
  ];
  const counts = Object.fromEntries(
    [...new Set(rows.map((run) => run.status))].map((status) => [
      status,
      rows.filter((run) => run.status === status).length,
    ]),
  );
  const elapsed = Math.max(
    0,
    (Date.parse(job.finishedAt || new Date().toISOString()) - Date.parse(job.startedAt)) / 1000,
  );
  replace(
    area,
    el(
      'div',
      { class: 'job-header' },
      el(
        'div',
        {},
        el('h2', { 'aria-live': 'polite' }, 'Selected run ', badge(job.status)),
        el('span', {
          class: 'secondary',
          text: job.currentGate ? `Running ${job.currentGate}` : `${job.runs.length} recorded gate results`,
        }),
      ),
      job.status === 'running'
        ? btn(
            'Cancel run',
            () => {
              void action(async () => {
                state.job = await api(`/api/jobs/${job.id}/cancel`, {});
                renderJob();
                render();
              });
            },
            'danger',
          )
        : null,
      chooser,
    ),
    el(
      'div',
      { class: 'run-summary' },
      [
        [
          'Outcome',
          {
            completed: 'Passed',
            failed: 'Failed',
            error: 'Incomplete',
            interrupted: 'Interrupted',
            running: 'Running',
          }[job.status],
          `${job.plan.tier || 'Default'} · ${job.plan.gates.length} selected gates`,
        ],
        [
          'Results',
          `${counts.pass || 0} pass · ${counts.fail || 0} fail`,
          Object.entries(counts)
            .filter(([key]) => !['pass', 'fail'].includes(key))
            .map(([key, value]) => `${value} ${key}`)
            .join(' · ') || 'All selected results recorded',
        ],
        ['Elapsed', `${elapsed.toFixed(1)} s`, 'This invocation only'],
      ].map(([label, value, note]) =>
        el('dl', {}, el('dt', { text: label }), el('dd', {}, value, el('small', { text: note }))),
      ),
    ),
    evidenceAge(job.result || job.plan),
    el('p', {
      class: 'muted subtle',
      text: `${date(job.startedAt)}${job.result?.changed ? ' | Files changed during this run; result scope is stale.' : ' | Results describe this invocation, not continuing repository validity.'}`,
    }),
    issuesBox(job.error ? [job.error] : []),
    job.termination ? el('p', { class: 'muted subtle', text: job.termination }) : null,
    el(
      'div',
      { class: 'toolbar' },
      select(
        'run-result-filter',
        'Result',
        [['all', 'All results'], ...Object.entries(counts).map(([status, count]) => [status, `${status} · ${count}`])],
        state.resultFilter,
        (value) => {
          state.resultFilter = value;
        },
      ),
    ),
    el(
      'section',
      { 'data-results': '' },
      table(
        ['Gate', 'Result', 'Duration', 'Examined', 'Findings'],
        rows
          .filter((run) => state.resultFilter === 'all' || run.status === state.resultFilter)
          .map((run) =>
            recordRow(
              `run:${job.id}:${run.id}`,
              () => openGate(registry.find((gate) => gate.id === run.id) || run, run),
              el(
                'td',
                {},
                btn(run.id, () => openGate(registry.find((gate) => gate.id === run.id) || run, run), 'link'),
              ),
              el('td', {}, badge(run.status)),
              el('td', {
                class: 'id',
                text: run.ms === undefined ? '—' : `${run.ms} ms`,
              }),
              el('td', { class: 'id', text: run.examined ?? '—' }),
              el('td', {
                class: 'id',
                text: recorded.has(run.id) ? run.findings.length : '—',
              }),
            ),
          ),
      ),
    ),
    el('p', {
      class: 'muted subtle',
      text: 'Examined counts belong to each gate and may overlap. Unselected gates and incomplete results are not passes.',
    }),
    el(
      'details',
      { 'data-output': '', open: outputOpen },
      el('summary', {
        text: job.outputTruncated ? 'Command output (last 256 KiB; earlier output omitted)' : 'Command output',
      }),
      el('pre', { text: job.output || 'No command output received.' }),
    ),
  );
  markEvidence();
  updateSelection();
}
let polling;
function pollJob(id) {
  clearTimeout(polling);
  polling = setTimeout(() => {
    void action(async () => {
      const job = await api(`/api/jobs/${id}`);
      const summary = state.jobs.find((run) => run.id === id);
      if (summary) summary.status = job.status;
      if (state.job?.id === id) {
        state.job = job;
        renderJob();
      }
      if (job.status === 'running') pollJob(id);
      else {
        render();
        notice(`Check run ${job.status}.`);
      }
    });
  }, 1000);
}
async function refresh() {
  $('refresh').disabled = true;
  $('connection').textContent = 'Reading';
  $('freshness').textContent = 'Reading current files…';
  try {
    const first = !state.data;
    state.data = await api('/api/snapshot');
    observedGeneration = state.data.consistent ? state.data.generation : null;
    state.jobs = state.data.jobs || state.jobs;
    if (first && !state.data.work.items.length) state.view = 'repository';
    if (first && state.jobs.length) {
      state.job = await api(`/api/jobs/${state.jobs.at(-1).id}`);
      if (state.job.status === 'running') pollJob(state.job.id);
    }
    document.title = `${state.data.name} · rungs`;
    $('repo-name').textContent = state.data.name;
    $('repo-root').textContent = state.data.root;
    $('repo-root').title = state.data.root;
    const git = state.data.git;
    $('repo-branch').textContent =
      git.state === 'ok'
        ? `${git.branch || 'Detached'}${git.head ? ` / ${git.head.slice(0, 8)}` : ' / unborn'}${git.dirty ? ' / changes present' : ''}`
        : 'Git unavailable';
    $('version').textContent = `rungs ${state.data.toolVersion}`;
    $('identity-version').textContent =
      `CLI ${state.data.toolVersion} · pin ${state.data.install.pin.version || state.data.install.pin.state}`;
    $('identity-capture').textContent =
      `Captured ${date(state.data.capturedAt)} · ${state.data.generation.slice(0, 12)}`;
    $('mode').textContent = state.data.readOnly
      ? 'Read-only mode'
      : state.data.install.pin.compatible
        ? 'Checks available'
        : 'Checks unavailable';
    $('mode').title = state.data.readOnly
      ? 'Check execution is disabled for this launch.'
      : state.data.install.pin.reason;
    $('connection').textContent = 'Connected';
    $('work-count').textContent = String(state.data.work.items.filter((doc) => !doc.archived).length);
    $('gate-count').textContent = String(state.data.gates.registry.value?.gates.length || 0);
    $('freshness').className = state.data.consistent ? 'freshness' : 'freshness stale';
    $('freshness').textContent =
      `${state.data.consistent ? 'Snapshot captured' : 'Partial snapshot'} ${date(state.data.capturedAt)} · source ${state.data.generation.slice(0, 12)} · ${state.data.scan.files.toLocaleString()} files. Refresh runs no checks.`;
    render();
    renderJob();
  } catch (error) {
    $('connection').textContent = 'Unavailable';
    $('freshness').className = 'freshness error';
    $('freshness').textContent = error.message;
    if (!state.data)
      $('main').replaceChildren(
        empty(
          'Could not read the repository',
          error.message,
          el('p', {
            class: 'muted',
            text: 'Open the complete local launch address from the running rungs process.',
          }),
        ),
      );
    else notice(error.message);
  } finally {
    $('refresh').disabled = false;
  }
}
$('navigation').onclick = (event) => {
  const button = event.target.closest('[data-view]');
  if (!button || !state.data) return;
  navigate(button.dataset.view);
};
$('refresh').onclick = refresh;
$('export').onclick = () => {
  void action(async () => {
    const value = await api('/api/export');
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
    const link = el('a', { href: url, download: 'rungs-inspection.json' });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notice('Inspection export downloaded.');
  });
};
let checkingFreshness = false;
setInterval(() => {
  if (!state.data || document.hidden || checkingFreshness || $('refresh').disabled) return;
  checkingFreshness = true;
  api('/api/freshness')
    .then((value) => {
      $('connection').textContent = 'Connected';
      observedGeneration = value.complete ? value.generation : null;
      markEvidence();
      if (value.generation !== state.data.generation || !value.complete) {
        $('freshness').className = 'freshness stale';
        $('freshness').textContent =
          'Files changed or the scan is incomplete. Refresh to inspect current state; existing evidence stays visible.';
      }
    })
    .catch(() => {
      $('connection').textContent = 'Disconnected';
      observedGeneration = null;
      markEvidence();
      $('freshness').className = 'freshness error';
      $('freshness').textContent =
        'Could not check freshness. The foreground process may have stopped; this snapshot is no longer known to be current.';
    })
    .finally(() => {
      checkingFreshness = false;
    });
}, 10_000);

for (const [id, values] of [
  ['theme', ['light', 'dark']],
  ['density', ['compact', 'comfortable']],
]) {
  try {
    const saved = localStorage.getItem(`rungs-${id}`);
    if (values.includes(saved)) {
      $(id).value = saved;
      document.documentElement.dataset[id] = saved;
    }
  } catch {
    /* Presentation still works without storage. */
  }
  $(id).onchange = () => {
    document.documentElement.dataset[id] = $(id).value;
    try {
      localStorage.setItem(`rungs-${id}`, $(id).value);
    } catch {
      /* Keep the in-memory preference. */
    }
  };
}
let paletteFocus;
function fillPalette() {
  const query = $('palette-search').value.toLowerCase().trim();
  const options = [
    ...[
      ['work', 'Work'],
      ['gates', 'Gates'],
      ['repository', 'Installation'],
      ['agent', 'Agent setup'],
      ['diagnostics', 'Diagnostics'],
    ].map(([view, label]) => ({
      label,
      detail: 'View',
      open: () => navigate(view),
    })),
    ...(state.data?.agent?.skills?.skills || []).map((skill) => ({
      label: skill.name,
      detail: `Skill · ${skill.path}`,
      open: () => openSkill(skill),
    })),
    ...(state.data?.work.items || []).map((doc) => ({
      label: `${doc.id} · ${doc.title}`,
      detail: doc.path,
      open: () => openWork(doc),
    })),
    ...(state.data?.work.decisions || []).map((doc) => ({
      label: `${doc.id} · ${doc.title}`,
      detail: doc.path,
      open: () => openWork(doc),
    })),
    ...(state.data?.gates.registry.value?.gates || []).map((gate) => ({
      label: gate.id,
      detail: `Gate · ${gate.executionSurface}`,
      open: () => openGate(gate),
    })),
  ].filter((option) => `${option.label} ${option.detail}`.toLowerCase().includes(query));
  replace(
    $('palette-results'),
    options.slice(0, 20).map((option) =>
      btn([el('span', { text: option.label }), el('small', { text: option.detail })], () => {
        $('palette').close();
        option.open();
      }),
    ),
    options.length > 20
      ? el('p', {
          class: 'muted subtle',
          text: `Showing 20 of ${options.length}. Refine the search.`,
        })
      : null,
    options.length ? null : empty('No matches', 'Search a view name, work id, title or gate.'),
  );
}
function openPalette() {
  paletteFocus = document.activeElement;
  $('palette-search').value = '';
  fillPalette();
  if (!$('palette').open) $('palette').showModal();
  $('palette-search').focus();
}
$('go-to').onclick = openPalette;
$('palette-search').oninput = fillPalette;
$('close-palette').onclick = () => $('palette').close();
$('palette').addEventListener('close', () => {
  if ($('detail').open) $('close-detail').focus({ preventScroll: true });
  else if (paletteFocus?.isConnected) paletteFocus.focus({ preventScroll: true });
});
document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openPalette();
    return;
  }
  if (event.key === 'Escape') {
    if ($('palette').open) {
      event.preventDefault();
      $('palette').close();
    } else if ($('detail').open) {
      event.preventDefault();
      $('detail').close();
    }
    return;
  }
  if (
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.target.closest('input, select, textarea, [contenteditable]') ||
    $('palette').open
  )
    return;
  if (event.key === '/' && (!$('detail').open || wideEvidence.matches)) {
    event.preventDefault();
    $('search')?.focus();
  }
  if (event.key === '[' && $('detail').open) {
    event.preventDefault();
    backEvidence();
  }
});
void refresh();
