import { openColorAssessment } from './color-assessment';
import './styles.css';
import {
  LOCAL_ONLY,
  localApi,
  exportBackup,
  importBackup,
  eraseLocal,
  MAX_BACKUP_BYTES,
} from './local-store';
import { prepareLocalPhoto } from './local-photo';
import {
  categories,
  roles,
  statuses,
  defaults,
  suggestionSchema,
  type SuggestionRequest,
  localDate,
  type Entity,
  type Item,
  type DailyLog,
  type Combination,
  type Preferences,
  type Feedback,
} from '../shared/schemas';
import type { Suggestion } from '../recommendations/engine';
type Me = {
  id: string;
  preferences: Preferences;
  revision: number;
  local: boolean;
  fixture?: string;
};
let me: Me,
  items: Entity<Item>[] = [],
  logs: Entity<DailyLog>[] = [],
  combos: Entity<Combination>[] = [],
  feedback: Entity<Feedback>[] = [];
let fixture = 'alice',
  selected = new Set<string>(),
  date = '',
  search = '',
  category = '',
  filter = 'active',
  suggestions: (Suggestion & {
    sessionId: string;
    context: SuggestionRequest;
  })[] = [];
let suggestionContext: SuggestionRequest | null = null;
let sessionExclusions: string[][] = [];
let activeAccount: string | null = null,
  accountEpoch = 0,
  locked = false;
let screen = 'today',
  loading = false,
  session = 0;
const app = document.querySelector<HTMLDivElement>('#app')!;
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  text = '',
) {
  const n = document.createElement(tag);
  n.className = cls;
  n.textContent = text;
  return n;
}
function button(text: string, action: () => void, cls = 'button') {
  const n = el('button', cls, text);
  n.type = 'button';
  n.addEventListener('click', action);
  return n;
}
function label(text: string, input: HTMLElement) {
  const n = el('div', 'field');
  const title = el('label', 'label', text);
  input.id ||= 'field-' + crypto.randomUUID();
  title.htmlFor = input.id;
  n.append(title, input);
  return n;
}
function input(value = '', type = 'text') {
  const n = el('input');
  n.type = type;
  n.value = value;
  return n;
}
function select(options: readonly string[], value: string) {
  const n = el('select');
  for (const v of options) {
    const o = el('option', '', v.replaceAll('_', ' '));
    o.value = v;
    n.append(o);
  }
  n.value = value;
  return n;
}
function check(text: string, value: boolean) {
  const n = input('', 'checkbox');
  n.checked = value;
  return { node: label(text, n), input: n };
}
const readable = (s: string) => s.replaceAll('_', ' ');
function message(text: string, error = false) {
  document.querySelector('#notice')?.remove();
  const n = el('div', error ? 'notice error' : 'notice', text);
  n.id = 'notice';
  n.setAttribute('role', error ? 'alert' : 'status');
  app.prepend(n);
}
function forgetPrivateState() {
  accountEpoch++;
  items = [];
  logs = [];
  combos = [];
  feedback = [];
  suggestions = [];
  suggestionContext = null;
  sessionExclusions = [];
  selected.clear();
  date = '';
  search = '';
  category = '';
  filter = 'active';
  activeAccount = null;
  if (me) me = { ...me, preferences: defaults };
  document.querySelectorAll('dialog').forEach((d) => d.remove());
}
function lockSession() {
  session++;
  locked = true;
  loading = false;
  forgetPrivateState();
  const panel = el('section', 'panel');
  panel.append(
    el('h1', '', 'Your session changed'),
    el(
      'p',
      'muted',
      'Private screens have been cleared. Reload to open the signed-in account.',
    ),
    button('Reload account', () => location.reload()),
  );
  app.replaceChildren(panel);
}
async function api<T>(
  path: string,
  body?: unknown,
  method = body ? 'POST' : 'GET',
): Promise<T> {
  if (LOCAL_ONLY) return localApi<T>(path, body, method);
  const epoch = accountEpoch;
  const headers: Record<string, string> = {};
  if (import.meta.env.DEV) headers['X-Dev-Account'] = fixture;
  if (activeAccount && !(path === '/me' && method === 'GET'))
    headers['X-Account-Id'] = activeAccount;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch('/api/v1' + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = (await response.json()) as T & {
    error?: { message: string; code?: string };
  };
  if (epoch !== accountEpoch)
    throw new Error('The session changed. The old response was discarded.');
  if (!response.ok) {
    if (response.status === 401 || data.error?.code === 'ACCOUNT_CHANGED')
      lockSession();
    throw new Error(data.error?.message ?? 'Unable to connect.');
  }
  return data;
}
async function all<T>(path: string) {
  const records: Entity<T>[] = [];
  let after: string | null = '';
  do {
    const page: { records: Entity<T>[]; next: string | null } = await api(
      path + '?limit=100&after=' + encodeURIComponent(after),
    );
    records.push(...page.records);
    after = page.next;
    if (records.length > 10000)
      throw new Error('Collection exceeds this version’s limits.');
  } while (after);
  return records;
}
async function load() {
  const mine = ++session;
  loading = true;
  try {
    const profile = await api<Me>('/me');
    if (mine !== session) return;
    if (activeAccount && activeAccount !== profile.id) {
      forgetPrivateState();
      app.replaceChildren(el('p', 'loading', 'Opening this account…'));
    }
    activeAccount = profile.id;
    const [a, b, c, d] = await Promise.all([
      all<Item>('/items'),
      all<DailyLog>('/daily-logs'),
      all<Combination>('/combinations'),
      all<Feedback>('/feedback'),
    ]);
    if (mine !== session) return;
    me = profile;
    items = a;
    logs = b;
    combos = c;
    feedback = d;
    date ||= localDate(me.preferences.timezone);
    locked = false;
    loading = false;
    render();
  } catch (e) {
    if (mine !== session) return;
    loading = false;
    app.replaceChildren(el('div', 'loading', 'Your wardrobe is waiting.'));
    const panel = el('section', 'panel');
    panel.append(
      el('h1', '', 'Let’s open Spare Oom'),
      el('p', 'muted', String((e as Error).message)),
      button('Try again', () => void load()),
    );
    app.append(panel);
  }
}
function currentLog() {
  return logs.find((l) => l.id === date);
}
function review(ids: string[]) {
  selected = new Set(ids.filter((id) => items.some((i) => i.id === id)));
  screen = 'today';
  history.replaceState(null, '', screenUrl('today'));
  render();
  document.querySelector('#log-review')?.scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth',
    block: 'center',
  });
}
async function save(
  kind: string,
  id: string,
  revision: number,
  data: unknown,
  method = 'PUT',
) {
  return api<Entity<unknown>>(
    '/' + kind + '/' + id,
    { mutationId: crypto.randomUUID(), baseRevision: revision, data },
    method,
  );
}
function heading(kicker: string, title: string, detail: string) {
  const h = el('header', 'page-heading');
  h.append(
    el('p', 'eyebrow', kicker),
    el('h1', '', title),
    el('p', 'muted', detail),
  );
  return h;
}
function navigate(next: string) {
  screen = next;
  history.pushState(null, '', screenUrl(next));
  render();
  window.scrollTo(0, 0);
}
function shell() {
  app.replaceChildren();
  const top = el('header', 'topbar');
  const brand = button('Spare Oom', () => navigate('today'), 'brand');
  brand.setAttribute('aria-label', 'Spare Oom home');
  top.append(
    brand,
    el('span', 'tagline', 'Your wardrobe, rediscovered'),
    button('Settings', () => navigate('settings'), 'quiet'),
  );
  app.append(top);
  if (LOCAL_ONLY) {
    const bar = el('div', 'local-banner');
    bar.append(
      el('span', '', 'Saved on this device · no automatic sync'),
      button('Backup & storage', () => navigate('settings'), 'quiet'),
    );
    app.append(bar);
  }
  if (me.local) {
    const bar = el('div', 'local-banner');
    bar.append(
      el('span', '', 'Local development · synthetic fixture account'),
      label('Account', select(['alice', 'bob'], fixture)),
    );
    bar.querySelector('select')!.addEventListener('change', async (e) => {
      session++;
      fixture = (e.target as HTMLSelectElement).value;
      forgetPrivateState();
      app.replaceChildren(el('p', 'loading', 'Opening this account…'));
      await load();
    });
    app.append(bar);
  }
  const main = el('main');
  main.id = 'main';
  app.append(main);
  const nav = el('nav', 'bottom-nav');
  nav.setAttribute('aria-label', 'Main navigation');
  for (const [id, title] of [
    ['today', 'Today'],
    ['collection', 'Collection'],
    ['history', 'History'],
  ]) {
    const n = button(title, () => navigate(id), 'nav-item');
    if (screen === id) n.setAttribute('aria-current', 'page');
    nav.append(n);
  }
  app.append(nav);
  return main;
}
function render() {
  if (!me || loading || locked) return;
  const main = shell();
  if (screen === 'collection') collection(main);
  else if (screen === 'history') historyView(main);
  else if (screen === 'settings') settings(main);
  else today(main);
}
function illustration(item: Item) {
  const box = el('div', 'item-art');
  box.dataset.category = item.category;
  const glyph: Record<string, string> = {
    clothing: '♧',
    jewelry: '◇',
    watches: '◷',
    shoes: '⌁',
    bags: '▱',
    belts: '∿',
    scarves: '≈',
    ties: '⋈',
    hats: '⌒',
    sunglasses: '∞',
  };
  box.append(el('span', 'item-glyph', glyph[item.category]));
  box.setAttribute('aria-hidden', 'true');
  return box;
}
function itemCard(entity: Entity<Item>, pick = false) {
  const i = entity.data;
  const card = el('article', 'item-card');
  if (LOCAL_ONLY && typeof i.attributes.localPhoto === 'string') {
    const photo = el('img', 'item-photo');
    photo.src = i.attributes.localPhoto;
    photo.alt = i.name;
    photo.loading = 'lazy';
    card.append(photo);
  } else card.append(illustration(i));
  const body = el('div', 'item-body');
  body.append(
    el('p', 'eyebrow', readable(i.category) + ' · ' + readable(i.role)),
    el('h3', '', i.name),
  );
  const meta = [
    i.colors.join(', '),
    i.archived
      ? 'Archived'
      : i.status !== 'available'
        ? readable(i.status)
        : '',
    i.recurring ? 'Recurring' : '',
  ].filter(Boolean);
  body.append(
    el('p', 'small muted', meta.join(' · ') || 'Ready to make your own'),
  );
  if (pick) {
    const choose = button(
      selected.has(entity.id) ? 'Selected ✓' : 'Select',
      () => {
        selected.has(entity.id)
          ? selected.delete(entity.id)
          : selected.add(entity.id);
        render();
      },
      selected.has(entity.id) ? 'button selected' : 'secondary',
    );
    choose.setAttribute('aria-pressed', String(selected.has(entity.id)));
    body.append(choose);
  } else
    body.append(
      button('Edit details', () => editItem(entity), 'quiet'),
      button('Wore this', () => review([entity.id]), 'secondary'),
    );
  card.append(body);
  return card;
}
function today(main: HTMLElement) {
  main.append(
    heading(
      'MAKE ROOM FOR THE EVERYDAY',
      'What feels like you today?',
      'A familiar favorite. An unexpected pairing. All from your own collection.',
    ),
  );
  const tools = el('div', 'toolbar');
  const dateInput = input(date, 'date');
  dateInput.max = localDate(me.preferences.timezone);
  dateInput.addEventListener('change', () => {
    if (!dateInput.value) return;
    date = dateInput.value;
    selected.clear();
    suggestions = [];
    suggestionContext = null;
    sessionExclusions = [];
    render();
  });
  tools.append(
    label('Wear date', dateInput),
    button('Add an item', () => editItem(), 'secondary'),
  );
  main.append(tools);
  if (!items.length) {
    const welcome = el('section', 'welcome');
    welcome.append(
      el('div', 'door', '✧'),
      el('h2', '', 'A little room for things you love'),
      el(
        'p',
        '',
        'Start with a handful of clothes, jewelry or accessories. A name and category are enough.',
      ),
      button('Add your first item', () => editItem()),
      el(
        'p',
        'small muted',
        'No shopping lists. No pressure to photograph everything.',
      ),
    );
    main.append(welcome);
    return;
  }
  const reviewPanel = el('section', 'panel');
  reviewPanel.id = 'log-review';
  const existing = currentLog();
  reviewPanel.append(
    el('h2', '', existing ? 'Your recorded day' : 'Record what you wore'),
    el(
      'p',
      'muted',
      'Only confirmed items count as worn. ' +
        (existing
          ? `This day is ${existing.data.coverage}.`
          : 'Unrecorded days stay unknown.'),
    ),
  );
  const chips = el('div', 'chips');
  for (const id of selected) {
    const item = items.find((i) => i.id === id);
    if (item) {
      const b = button(
        item.data.name + ' ×',
        () => {
          selected.delete(id);
          render();
        },
        'chip',
      );
      b.setAttribute('aria-label', 'Remove ' + item.data.name);
      chips.append(b);
      if (item.data.status !== 'available' || item.data.archived)
        reviewPanel.append(
          el(
            'p',
            'small warning',
            `${item.data.name} is currently ${item.data.archived ? 'archived' : item.data.status}. You can still record a known wear.`,
          ),
        );
    }
  }
  reviewPanel.append(chips);
  if (!selected.size)
    reviewPanel.append(
      el(
        'p',
        'small muted',
        'Choose items below, repeat a day, or use a saved combination.',
      ),
    );
  const controls = el('div', 'actions');
  controls.append(
    button('Choose items', () => pickItems()),
    button(
      existing ? 'Edit recorded day' : 'Save partial day',
      () => void confirmLog(false),
      'secondary',
    ),
    button('Mark complete', () => void confirmLog(true), 'quiet'),
  );
  if (existing)
    controls.append(
      button(
        'Load recorded items',
        () => review(existing.data.itemIds),
        'quiet',
      ),
    );
  const last = [...logs]
    .filter((l) => l.id < date)
    .sort((a, b) => b.id.localeCompare(a.id))[0];
  if (last)
    controls.append(
      button(
        'Repeat last recorded day',
        () => review(last.data.itemIds),
        'quiet',
      ),
    );
  const recurring = items.filter((i) => i.data.recurring && !i.data.archived);
  if (recurring.length)
    controls.append(
      button(
        'Add recurring items',
        () => {
          recurring.forEach((i) => selected.add(i.id));
          render();
        },
        'quiet',
      ),
    );
  reviewPanel.append(controls);
  main.append(reviewPanel);
  const suggestPanel = el('section', 'suggest-section');
  suggestPanel.append(
    el('div', 'section-heading', 'A fresh look at what you own'),
    el(
      'p',
      'muted',
      'Choose the pieces you want to pair. Suggestions never record wear automatically.',
    ),
  );
  const roleSet = [
    ...new Set(
      items
        .filter((i) => i.data.status === 'available' && !i.data.archived)
        .map((i) => i.data.role),
    ),
  ];
  const roleControls = el('div', 'chips');
  const requested = new Set(
    suggestionContext?.slots ??
      roleSet.filter((r) => !['base', 'mid', 'outer'].includes(r)).slice(0, 2),
  );
  for (const role of roleSet) {
    const c = check(readable(role), requested.has(role));
    c.input.addEventListener('change', () => {
      c.input.checked ? requested.add(role) : requested.delete(role);
    });
    roleControls.append(c.node);
  }
  suggestPanel.append(roleControls);
  const lockSelected = check('Keep my selected pieces fixed', false);
  if (selected.size) suggestPanel.append(lockSelected.node);
  suggestPanel.append(
    button('Find combinations', async () => {
      try {
        if (!requested.size)
          throw new Error('Choose at least one kind of item.');
        const result = await api<{ results: Suggestion[]; outcome: string }>(
          '/suggestions',
          (suggestionContext = suggestionSchema.parse({
            date,
            seed: crypto.getRandomValues(new Uint32Array(1))[0],
            mode: 'selected',
            slots: [...requested],
            anchors: lockSelected.input.checked ? [...selected] : [],
            exploration: me.preferences.exploration,
          })),
        );
        sessionExclusions = [];
        suggestions = result.results.map((r) => ({
          ...r,
          sessionId: crypto.randomUUID(),
          context: suggestionContext!,
        }));
        render();
        if (!suggestions.length)
          message(
            result.outcome === 'SEARCH_BUDGET_EXHAUSTED'
              ? 'The search reached its limit. Try fewer roles.'
              : 'No matching combination yet. Try fewer roles or add an available item.',
          );
      } catch (e) {
        message((e as Error).message, true);
      }
    }),
  );
  const cards = el('div', 'suggest-grid');
  for (const [index, s] of suggestions.entries()) {
    const card = el('article', 'suggest-card');
    card.dataset.sessionId = s.sessionId;
    card.append(
      el(
        'span',
        'eyebrow',
        s.starter ? 'STARTER COMBINATION' : 'A PERSONAL COMBINATION',
      ),
    );
    for (const id of s.itemIds)
      card.append(
        el(
          'h3',
          '',
          items.find((i) => i.id === id)?.data.name ?? 'Unavailable item',
        ),
      );
    card.append(
      el(
        'p',
        'small muted',
        s.reasons.join(' · ') ||
          'A starting point while your collection grows.',
      ),
      button('Review & log', () => review(s.itemIds)),
      button(
        'Save combination',
        () => editCombination(undefined, s.itemIds),
        'quiet',
      ),
      button('Like', () => void rate(s, 'like'), 'quiet'),
      button('Dislike', () => void rate(s, 'dislike'), 'quiet'),
      button('Try another', () => void replaceSuggestion(index), 'secondary'),
      button(
        'Suggest earrings',
        () => void replaceSuggestion(index, 'earrings'),
        'quiet',
      ),
      button(
        'Add a necklace',
        () => void replaceSuggestion(index, 'necklace'),
        'quiet',
      ),
    );
    cards.append(card);
  }
  suggestPanel.append(cards);
  main.append(suggestPanel);
  if (combos.length) {
    const section = el('section', 'panel');
    section.append(el('h2', '', 'Your familiar favorites'));
    for (const c of combos.slice(0, 6))
      section.append(button(c.data.name, () => review(c.data.itemIds), 'chip'));
    main.append(section);
  }
}
function collection(main: HTMLElement) {
  main.append(
    heading(
      'A PLACE FOR YOUR PIECES',
      'Your collection',
      'Start simple. Add details whenever you feel like it.',
    ),
  );
  const toolbar = el('div', 'toolbar');
  const query = input(search, 'search');
  query.placeholder = 'Find a name, color or detail';
  query.setAttribute('aria-label', 'Search collection');
  query.addEventListener('input', () => {
    search = query.value;
    drawGrid();
  });
  const cats = select(['', ...categories], category);
  cats.options[0].text = 'All categories';
  cats.setAttribute('aria-label', 'Filter category');
  cats.addEventListener('change', () => {
    category = cats.value;
    drawGrid();
  });
  const availability = select(
    ['active', 'all', 'archived', ...statuses],
    filter,
  );
  availability.setAttribute('aria-label', 'Filter availability');
  availability.addEventListener('change', () => {
    filter = availability.value;
    drawGrid();
  });
  toolbar.append(
    query,
    cats,
    availability,
    button('Add item', () => editItem()),
  );
  main.append(toolbar);
  const summary = el('p', 'small muted');
  const grid = el('div', 'collection-grid');
  main.append(summary, grid);
  function drawGrid() {
    grid.replaceChildren();
    const found = items
      .filter(
        ({ data: i }) =>
          (!category || i.category === category) &&
          (filter === 'all' ||
            (filter === 'active' && !i.archived) ||
            (filter === 'archived' && i.archived) ||
            (i.status === filter && !i.archived)) &&
          [
            i.name,
            i.description,
            i.brand,
            i.subcategory,
            ...i.colors,
            ...i.occasions,
            ...i.seasons,
          ]
            .join(' ')
            .toLowerCase()
            .includes(search.toLowerCase()),
      )
      .sort((a, b) => a.data.name.localeCompare(b.data.name));
    summary.textContent = `${found.length} ${found.length === 1 ? 'piece' : 'pieces'}`;
    for (const i of found) grid.append(itemCard(i));
    if (!found.length)
      grid.append(
        el('p', 'empty', 'No pieces here yet. Add one or change the filters.'),
      );
  }
  drawGrid();
  const saved = el('section', 'panel');
  saved.append(
    el('h2', '', 'Saved combinations'),
    button('Build a combination', () => editCombination(), 'secondary'),
  );
  for (const c of combos) {
    const row = el('div', 'saved-row');
    row.append(
      el('div', '', c.data.name),
      button('Wear again', () => review(c.data.itemIds), 'secondary'),
      button(
        'Make a variation',
        () => editCombination(undefined, c.data.itemIds),
        'quiet',
      ),
      button('Edit', () => editCombination(c), 'quiet'),
    );
    saved.append(row);
  }
  main.append(saved);
}
function historyView(main: HTMLElement) {
  main.append(
    heading(
      'THE DAYS YOU RECORDED',
      'A wardrobe with a story',
      'Recorded wears tell part of the story. Days without a log stay unknown.',
    ),
  );
  const summary = el('div', 'stats');
  summary.append(
    stat(
      logs.filter((l) => l.data.coverage === 'complete').length,
      'complete days',
    ),
    stat(
      logs.filter((l) => l.data.coverage === 'partial').length,
      'partial days',
    ),
    stat(
      logs.reduce((n, l) => n + l.data.itemIds.length, 0),
      'recorded item wears',
    ),
  );
  main.append(summary);
  const list = el('section', 'panel');
  list.append(el('h2', '', 'Recorded days'));
  if (!logs.length)
    list.append(el('p', 'muted', 'Your first recorded day will appear here.'));
  for (const log of [...logs].sort((a, b) => b.id.localeCompare(a.id))) {
    const row = el('div', 'history-row');
    const text = el('div');
    text.append(
      el('h3', '', log.id),
      el(
        'p',
        'small muted',
        log.data.coverage +
          ' · ' +
          (log.data.itemIds
            .map(
              (id) =>
                items.find((i) => i.id === id)?.data.name ?? 'Unavailable item',
            )
            .join(', ') || 'Nothing tracked'),
      ),
    );
    if (log.data.note) text.append(el('p', 'small', log.data.note));
    row.append(
      text,
      button(
        'Review',
        () => {
          date = log.id;
          review(log.data.itemIds);
        },
        'secondary',
      ),
    );
    list.append(row);
  }
  main.append(list);
  const counts = el('section', 'panel');
  counts.append(el('h2', '', 'Recorded wears by item'));
  for (const item of [...items].sort((a, b) =>
    a.data.name.localeCompare(b.data.name),
  )) {
    const n = logs.filter((l) => l.data.itemIds.includes(item.id)).length;
    const row = el('div', 'count-row');
    row.append(
      el('span', '', item.data.name),
      el(
        'span',
        'small muted',
        `${n || 'No'} recorded wears · tracking since ${item.data.trackedSince}`,
      ),
    );
    counts.append(row);
  }
  main.append(counts);
}
function stat(number: number, title: string) {
  const n = el('div', 'stat');
  n.append(el('strong', '', String(number)), el('span', 'small muted', title));
  return n;
}
function dialog(title: string) {
  const d = el('dialog');
  const form = el('form', 'editor');
  const head = el('div', 'dialog-heading');
  const heading = el('h2', '', title);
  heading.id = 'dialog-' + crypto.randomUUID();
  d.setAttribute('aria-labelledby', heading.id);
  head.append(
    heading,
    button('Close', () => d.close(), 'quiet'),
  );
  form.append(head);
  d.append(form);
  document.body.append(d);
  d.addEventListener('close', () => d.remove());
  return { d, form };
}
function editItem(entity?: Entity<Item>) {
  const { d, form } = dialog(entity ? 'A closer look' : 'Make a little room');
  const original = entity?.data;
  form.append(
    el(
      'p',
      'muted',
      'A name and category are enough to begin. You can refine the rest later.',
    ),
  );
  let localPhoto = original?.attributes.localPhoto;
  let photoTask: Promise<void> = Promise.resolve();
  let photoError = '';
  if (LOCAL_ONLY) {
    const picker = input('', 'file');
    picker.accept = 'image/jpeg,image/png,image/webp';
    const status = el(
      'p',
      'small muted',
      localPhoto
        ? 'Photo saved on this device.'
        : 'Optional. Photos stay on this device.',
    );
    const preview = el('img', 'photo-preview');
    if (typeof localPhoto === 'string') preview.src = localPhoto;
    preview.alt = 'Item photo preview';
    preview.hidden = !localPhoto;
    picker.addEventListener('change', () => {
      const file = picker.files?.[0];
      if (!file) return;
      photoError = '';
      status.textContent = 'Preparing photo…';
      picker.disabled = true;
      photoTask = prepareLocalPhoto(file)
        .then((photo) => {
          localPhoto = photo;
          preview.src = photo;
          preview.hidden = false;
          status.textContent = 'Ready to save with this item.';
        })
        .catch((e) => {
          photoError = (e as Error).message;
          status.textContent = photoError;
          picker.value = '';
        })
        .finally(() => {
          picker.disabled = false;
        });
    });
    form.append(
      label('Item photo', picker),
      preview,
      status,
      button(
        'Remove photo',
        () => {
          picker.value = '';
          photoTask = photoTask.then(() => {
            localPhoto = undefined;
            photoError = '';
            preview.removeAttribute('src');
            preview.hidden = true;
            status.textContent = 'Photo will be removed when you save.';
          });
        },
        'quiet',
      ),
    );
  }
  const name = input(original?.name ?? '');
  name.required = true;
  name.maxLength = 120;
  const cat = select(categories, original?.category ?? 'clothing');
  const role = select(roles, original?.role ?? 'top');
  const color = input(original?.colors.join(', ') ?? '');
  const status = select(statuses, original?.status ?? 'available');
  const tracked = input(
    original?.trackedSince ?? localDate(me.preferences.timezone),
    'date',
  );
  tracked.required = true;
  const notes = el('textarea');
  notes.value = original?.description ?? '';
  notes.maxLength = 2000;
  const favorite = check('Favorite', original?.favorite ?? false),
    recurring = check('Recurring item', original?.recurring ?? false),
    archived = check(
      'Archived — keep history, hide from suggestions',
      original?.archived ?? false,
    );
  cat.addEventListener('change', () => {
    role.value = (
      {
        clothing: 'top',
        jewelry: 'necklace',
        watches: 'watch',
        shoes: 'shoes',
        bags: 'bag',
        belts: 'neckwear',
        scarves: 'neckwear',
        ties: 'neckwear',
        hats: 'headwear',
        sunglasses: 'headwear',
      } as Record<string, string>
    )[cat.value];
  });
  form.append(label('Item name', name));
  const fields = el('div', 'form-grid');
  fields.append(
    label('Category', cat),
    label('Role in a combination', role),
    label('Colors, separated by commas', color),
    label('Availability', status),
    label('Tracking since', tracked),
  );
  form.append(fields, label('Notes', notes));
  const checks = el('div', 'checks');
  checks.append(favorite.node, recurring.node);
  if (entity) checks.append(archived.node);
  form.append(
    checks,
    el(
      'p',
      'small muted',
      'Photo capture is not available yet. Your item works without a photo.',
    ),
  );
  const details = el('details', 'more-details');
  details.append(el('summary', '', 'More details, whenever you’re ready'));
  const optionalFields = [
    ['Brand', original?.brand ?? ''],
    ['Material', original?.material ?? ''],
    ['Pattern', original?.pattern ?? ''],
    ['Seasons, separated by commas', original?.seasons.join(', ') ?? ''],
    ['Occasions, separated by commas', original?.occasions.join(', ') ?? ''],
    ['Metal appearance', original?.metalTone ?? ''],
    ['Private storage label', original?.storageLabel ?? ''],
  ].map(([title, value]) => ({ title, control: input(value) }));
  for (const field of optionalFields)
    details.append(label(field.title, field.control));
  const warmth = select(
    ['', '1', '2', '3'],
    original?.warmth?.toString() ?? '',
  );
  warmth.options[0].text = 'Unknown';
  const acquired = input(original?.acquiredDate ?? '', 'date');
  const sentimental = check('Sentimental item', original?.sentimental ?? false),
    occasionOnly = check(
      'Only for special occasions',
      original?.occasionOnly ?? false,
    );
  details.append(
    label('Warmth (1 light, 3 warm)', warmth),
    label('Acquired date (optional)', acquired),
    sentimental.node,
    occasionOnly.node,
  );
  form.append(details);
  const error = el('p', 'form-error');
  error.setAttribute('role', 'alert');
  const submit = el('button', 'button', 'Save item');
  submit.type = 'submit';
  form.append(error, submit);
  const id = entity?.id ?? crypto.randomUUID();
  let mutationId = crypto.randomUUID(),
    pendingBody = '';
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submit.disabled = true;
    error.textContent = '';
    try {
      await photoTask;
      if (photoError)
        throw new Error(photoError + ' Choose another photo or remove it.');
      const attributes = { ...original?.attributes };
      if (LOCAL_ONLY) {
        if (typeof localPhoto === 'string') attributes.localPhoto = localPhoto;
        else delete attributes.localPhoto;
      }
      const data = {
        ...original,
        attributes,
        name: name.value.trim(),
        category: cat.value,
        role: role.value,
        colors: color.value
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        status: status.value,
        trackedSince: tracked.value,
        description: notes.value,
        favorite: favorite.input.checked,
        recurring: recurring.input.checked,
        archived: archived.input.checked,
        brand: optionalFields[0].control.value,
        material: optionalFields[1].control.value,
        pattern: optionalFields[2].control.value,
        seasons: optionalFields[3].control.value
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        occasions: optionalFields[4].control.value
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        metalTone: optionalFields[5].control.value,
        storageLabel: optionalFields[6].control.value,
        warmth: warmth.value ? Number(warmth.value) : null,
        acquiredDate: acquired.value || null,
        sentimental: sentimental.input.checked,
        occasionOnly: occasionOnly.input.checked,
      };
      const body = JSON.stringify(data);
      if (pendingBody && body !== pendingBody) mutationId = crypto.randomUUID();
      pendingBody = body;
      await api(
        '/items/' + id,
        { mutationId, baseRevision: entity?.revision ?? 0, data },
        'PUT',
      );
      d.close();
      await load();
      message('Item saved.');
    } catch (e) {
      error.textContent = (e as Error).message;
      submit.disabled = false;
    }
  });
  d.showModal();
  name.focus();
}
function pickItems() {
  const { d, form } = dialog('Choose what you wore');
  const draft = new Set(selected);
  const query = input('', 'search');
  query.placeholder = 'Search pieces';
  const group = el('div', 'picker-list');
  function draw() {
    group.replaceChildren();
    for (const i of [...items]
      .sort((a, b) => a.data.name.localeCompare(b.data.name))
      .filter((i) =>
        i.data.name.toLowerCase().includes(query.value.toLowerCase()),
      )) {
      const c = check(
        i.data.name +
          (i.data.archived
            ? ' · archived'
            : i.data.status === 'available'
              ? ''
              : ' · ' + i.data.status),
        draft.has(i.id),
      );
      c.input.addEventListener('change', () => {
        c.input.checked ? draft.add(i.id) : draft.delete(i.id);
      });
      group.append(c.node);
    }
  }
  query.addEventListener('input', draw);
  form.append(
    label('Find an item', query),
    group,
    button('Review selected items', () => {
      selected = draft;
      d.close();
      render();
    }),
  );
  draw();
  d.showModal();
}
async function confirmLog(complete: boolean) {
  const { d, form } = dialog(
    complete ? 'Confirm your day' : 'Save recorded wear',
  );
  const ids = [...selected],
    existing = currentLog();
  form.append(
    el(
      'p',
      '',
      `Wear date: ${date} · ${ids.length} selected ${ids.length === 1 ? 'item' : 'items'}`,
    ),
  );
  if (!ids.length && !complete) {
    form.append(
      el(
        'p',
        'warning',
        'Choose at least one item, or mark the day complete with nothing tracked.',
      ),
    );
    d.showModal();
    return;
  }
  if (existing)
    form.append(
      el(
        'p',
        'warning',
        'This replaces the items already recorded for this day. Load the recorded items first if you want to keep them.',
      ),
    );
  for (const id of ids)
    form.append(el('p', '', items.find((i) => i.id === id)!.data.name));
  form.append(
    el(
      'p',
      'small muted',
      complete
        ? ids.length
          ? 'A complete day means you have finished recording this day.'
          : 'This explicitly records a complete day with nothing tracked.'
        : 'Partial means these items are known, but the rest of the day may be unknown.',
    ),
  );
  const note = el('textarea');
  note.value = existing?.data.note ?? '';
  note.maxLength = 2000;
  form.append(label('Optional note', note));
  const error = el('p', 'form-error');
  error.setAttribute('role', 'alert');
  const submit = el(
    'button',
    'button',
    complete ? 'Confirm complete day' : 'Confirm partial day',
  );
  submit.type = 'submit';
  form.append(error, submit);
  let mutation = crypto.randomUUID(),
    prior = '';
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submit.disabled = true;
    try {
      const data = {
        itemIds: ids,
        coverage: complete ? 'complete' : 'partial',
        note: note.value,
        occasion: existing?.data.occasion ?? '',
      };
      const body = JSON.stringify(data);
      if (prior && prior !== body) mutation = crypto.randomUUID();
      prior = body;
      await api(
        '/daily-logs/' + date,
        { mutationId: mutation, baseRevision: existing?.revision ?? 0, data },
        'PUT',
      );
      d.close();
      selected.clear();
      await load();
      message('Wear recorded for ' + date + '.');
    } catch (e) {
      error.textContent = (e as Error).message;
      submit.disabled = false;
    }
  });
  d.showModal();
}
function editCombination(
  entity?: Entity<Combination>,
  startingIds: string[] = [],
) {
  const { d, form } = dialog(
    entity ? 'Edit combination' : 'Keep a combination',
  );
  const name = input(entity?.data.name ?? '');
  name.required = true;
  name.maxLength = 120;
  form.append(label('Combination name', name));
  const draft = new Set(entity?.data.itemIds ?? startingIds);
  for (const item of items) {
    const c = check(item.data.name, draft.has(item.id));
    c.input.addEventListener('change', () => {
      c.input.checked ? draft.add(item.id) : draft.delete(item.id);
    });
    form.append(c.node);
  }
  const error = el('p', 'form-error');
  error.setAttribute('role', 'alert');
  const submit = el('button', 'button', 'Save combination');
  submit.type = 'submit';
  form.append(error, submit);
  const id = entity?.id ?? crypto.randomUUID();
  let mutation = crypto.randomUUID(),
    prior = '';
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submit.disabled = true;
    try {
      const data = { ...entity?.data, name: name.value, itemIds: [...draft] };
      const body = JSON.stringify(data);
      if (prior && prior !== body) mutation = crypto.randomUUID();
      prior = body;
      await api(
        '/combinations/' + id,
        { mutationId: mutation, baseRevision: entity?.revision ?? 0, data },
        'PUT',
      );
      d.close();
      await load();
      message('Combination saved.');
    } catch (e) {
      error.textContent = (e as Error).message;
      submit.disabled = false;
    }
  });
  d.showModal();
}
async function replaceSuggestion(
  index: number,
  role?: 'earrings' | 'necklace',
) {
  const current = suggestions[index];
  if (!current || !suggestionContext) return;
  try {
    if (
      role &&
      suggestionContext.anchors.some(
        (id) => items.find((i) => i.id === id)?.data.role === role,
      )
    )
      throw new Error(
        'That piece is fixed. Change your selected pieces before replacing it.',
      );
    const exclusions = [
      ...sessionExclusions,
      ...suggestions.map((s) => s.itemIds),
    ].slice(-30);
    const context = {
      ...current.context,
      seed: crypto.getRandomValues(new Uint32Array(1))[0],
      excludeCombinations: exclusions,
    };
    if (role) {
      context.slots = [role];
      context.anchors = current.itemIds.filter(
        (id) => items.find((i) => i.id === id)?.data.role !== role,
      );
    }
    const result = await api<{ results: Suggestion[]; outcome: string }>(
      '/suggestions',
      context,
    );
    if (!result.results.length) {
      message(
        'No other matching choice yet. Your current combinations are still here.',
      );
      return;
    }
    sessionExclusions = [...sessionExclusions, current.itemIds].slice(-27);
    suggestions[index] = {
      ...result.results[0],
      sessionId: current.sessionId,
      context,
    };
    render();
  } catch (e) {
    message((e as Error).message, true);
  }
}
async function rate(s: Suggestion, action: 'like' | 'dislike') {
  try {
    const bytes = new TextEncoder().encode([...s.itemIds].sort().join('|'));
    const h = Array.from(
      new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
      (b) => b.toString(16).padStart(2, '0'),
    ).join('');
    const id =
      h.slice(0, 8) +
      '-' +
      h.slice(8, 12) +
      '-4' +
      h.slice(13, 16) +
      '-a' +
      h.slice(17, 20) +
      '-' +
      h.slice(20, 32);
    const current = feedback.find((f) => f.id === id);
    await save('feedback', id, current?.revision ?? 0, {
      itemIds: s.itemIds,
      action,
    });
    feedback = await all('/feedback');
    message('Preference saved for this combination.');
  } catch (e) {
    message((e as Error).message, true);
  }
}
function settings(main: HTMLElement) {
  main.append(
    heading(
      'YOUR OWN LITTLE ROOM',
      'Make yourself at home',
      'Private by default. Your preferences belong to you.',
    ),
  );
  if (LOCAL_ONLY) {
    const colors = el('section', 'panel');
    const palette = me.preferences.coloring.approvedPalette;
    colors.append(
      el('h2', '', 'Your personal palette'),
      el(
        'p',
        'muted',
        'Use a self-photo to sample colors and compare palettes. The photo stays in memory and is discarded when you close the assessment.',
      ),
    );
    const saveColoring = async (coloring: Preferences['coloring']) => {
      await api(
        '/me',
        {
          mutationId: crypto.randomUUID(),
          baseRevision: me.revision,
          data: { ...me.preferences, coloring },
        },
        'PATCH',
      );
      await load();
      message('Personal palette saved.');
    };
    colors.append(
      button('Assess colors from a self-photo', () =>
        openColorAssessment(async (approvedPalette, enabled) => {
          await saveColoring({
            ...me.preferences.coloring,
            approvedPalette,
            mode: enabled ? 'coordinate' : 'ignore',
          });
        }),
      ),
    );
    if (palette) {
      colors.append(
        el('h3', '', palette.name),
        el('p', '', palette.colors.map((c) => c.label).join(', ')),
        el(
          'p',
          'small muted',
          me.preferences.coloring.mode === 'coordinate'
            ? 'Approved palette is enabled as a soft suggestion preference.'
            : 'Approved palette is saved. Palette-based suggestions are off.',
        ),
      );
      colors.append(
        button(
          me.preferences.coloring.mode === 'coordinate'
            ? 'Stop using palette in suggestions'
            : 'Use saved palette in suggestions',
          async () => {
            try {
              await saveColoring({
                ...me.preferences.coloring,
                mode:
                  me.preferences.coloring.mode === 'coordinate'
                    ? 'ignore'
                    : 'coordinate',
              });
            } catch (e) {
              message((e as Error).message, true);
            }
          },
          'secondary',
        ),
        button(
          'Clear saved palette',
          async () => {
            try {
              await saveColoring({
                ...me.preferences.coloring,
                approvedPalette: null,
                mode: 'ignore',
              });
            } catch (e) {
              message((e as Error).message, true);
            }
          },
          'quiet',
        ),
      );
    }
    main.append(colors);
  }
  const panel = el('form', 'panel');
  const zone = input(me.preferences.timezone);
  const exploration = select(
    ['familiar', 'balanced', 'varied'],
    me.preferences.exploration,
  );
  const metals = select(
    ['no_preference', 'usually_match', 'mix_welcome'],
    me.preferences.mixedMetals,
  );
  const colors = input(me.preferences.favoredColors.join(', '));
  const avoid = input(me.preferences.avoidedColors.join(', '));
  panel.append(
    label('Timezone', zone),
    button(
      'Use this device’s timezone',
      () => {
        zone.value = Intl.DateTimeFormat().resolvedOptions().timeZone;
      },
      'quiet',
    ),
    el(
      'p',
      'small muted',
      'Changing timezone never moves past recorded dates.',
    ),
    label('Combination exploration', exploration),
    label('Metal preference', metals),
    label('Favored colors', colors),
    label('Less preferred colors', avoid),
  );
  const catChecks = categories.map((c) => ({
    category: c,
    ...check(c, me.preferences.enabledCategories.includes(c)),
  }));
  const group = el('fieldset');
  group.append(el('legend', '', 'Categories to use'));
  catChecks.forEach((c) => group.append(c.node));
  panel.append(group);
  const excluded = input(me.preferences.excludedColors.join(', '));
  panel.append(label('Exclude these colors from suggestions', excluded));
  const capacities = el('fieldset');
  capacities.append(el('legend', '', 'Your accessory limits'));
  const capacityControls = (
    Object.keys(
      me.preferences.capacities,
    ) as (keyof Preferences['capacities'])[]
  ).map((role) => {
    const control = input(String(me.preferences.capacities[role]), 'number');
    control.min = '1';
    control.max =
      role === 'rings'
        ? '10'
        : role === 'bracelet'
          ? '5'
          : role === 'necklace'
            ? '3'
            : '2';
    control.step = '1';
    capacities.append(label('Maximum ' + role, control));
    return { role, control };
  });
  panel.append(capacities);
  const likedPairs = me.preferences.likedPairs.map(
      (p) => [...p] as [string, string],
    ),
    avoidedPairs = me.preferences.avoidedPairs.map(
      (p) => [...p] as [string, string],
    );
  const pairing = el('details', 'more-details');
  pairing.append(el('summary', '', 'Pairing preferences'));
  const rules = el('div');
  function drawRules() {
    rules.replaceChildren();
    for (const [list, kind] of [
      [likedPairs, 'Like together'],
      [avoidedPairs, 'Never suggest together'],
    ] as const)
      for (const pair of list) {
        const row = el('div', 'saved-row');
        row.append(
          el(
            'span',
            'small',
            kind +
              ': ' +
              pair
                .map(
                  (id) =>
                    items.find((i) => i.id === id)?.data.name ??
                    'Unavailable item',
                )
                .join(' + '),
          ),
          button(
            'Remove',
            () => {
              list.splice(list.indexOf(pair), 1);
              drawRules();
            },
            'quiet',
          ),
        );
        rules.append(row);
      }
  }
  drawRules();
  pairing.append(rules);
  if (items.length > 1) {
    const choices = items.map((i) => i.id),
      left = select(choices, choices[0]),
      right = select(choices, choices[1]);
    for (const field of [left, right])
      for (const option of field.options)
        option.text = items.find((i) => i.id === option.value)!.data.name;
    pairing.append(label('First piece', left), label('Second piece', right));
    const addRule = (list: [string, string][]) => {
      if (left.value === right.value) {
        message('Choose two different pieces.', true);
        return;
      }
      const pair = [left.value, right.value].sort() as [string, string];
      if (!list.some((p) => p[0] === pair[0] && p[1] === pair[1]))
        list.push(pair);
      drawRules();
    };
    pairing.append(
      button('Like this pair', () => addRule(likedPairs), 'secondary'),
      button('Never suggest this pair', () => addRule(avoidedPairs), 'quiet'),
    );
  } else
    pairing.append(
      el('p', 'small muted', 'Add two pieces to set a pairing preference.'),
    );
  panel.append(pairing);
  const profile = el('details', 'more-details');
  profile.append(el('summary', '', 'Optional personal color notes'));
  profile.append(
    el(
      'p',
      'small muted',
      'Private, subjective notes you can skip. Suggestions currently use your color preferences above; these notes do not change them.',
    ),
  );
  const undertone = select(
      ['unsure', 'warm', 'cool', 'neutral'],
      me.preferences.coloring.undertone,
    ),
    contrast = select(
      ['unsure', 'low', 'medium', 'high'],
      me.preferences.coloring.contrast,
    ),
    hair = input(me.preferences.coloring.hairColor),
    eyes = input(me.preferences.coloring.eyeColor),
    finishes = input(me.preferences.coloring.preferredFinishes.join(', '));
  profile.append(
    label('Undertone (optional)', undertone),
    label('Contrast (optional)', contrast),
    label('Hair color note', hair),
    label('Eye color note', eyes),
    label('Preferred metal finishes', finishes),
    button(
      'Clear color notes',
      () => {
        undertone.value = 'unsure';
        contrast.value = 'unsure';
        hair.value = '';
        eyes.value = '';
        finishes.value = '';
      },
      'quiet',
    ),
  );
  panel.append(profile);
  const error = el('p', 'form-error');
  error.setAttribute('role', 'alert');
  const submit = el('button', 'button', 'Save preferences');
  submit.type = 'submit';
  panel.append(error, submit);
  let mutation = crypto.randomUUID(),
    prior = '';
  panel.addEventListener('submit', async (e) => {
    e.preventDefault();
    submit.disabled = true;
    try {
      const split = (s: string) =>
        s
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      const data = {
        ...me.preferences,
        timezone: zone.value,
        exploration: exploration.value,
        mixedMetals: metals.value,
        favoredColors: split(colors.value),
        avoidedColors: split(avoid.value),
        capacities: Object.fromEntries(
          capacityControls.map((c) => [c.role, Number(c.control.value)]),
        ),
        excludedColors: split(excluded.value),
        likedPairs,
        avoidedPairs,
        coloring: {
          ...me.preferences.coloring,
          undertone: undertone.value,
          contrast: contrast.value,
          hairColor: hair.value,
          eyeColor: eyes.value,
          preferredFinishes: split(finishes.value),
          mode: me.preferences.coloring.mode,
        },
        enabledCategories: catChecks
          .filter((c) => c.input.checked)
          .map((c) => c.category),
      };
      const body = JSON.stringify(data);
      if (prior && prior !== body) mutation = crypto.randomUUID();
      prior = body;
      await api(
        '/me',
        { mutationId: mutation, baseRevision: me.revision, data },
        'PATCH',
      );
      await load();
      message('Preferences saved.');
    } catch (e) {
      error.textContent = (e as Error).message;
      submit.disabled = false;
    }
  });
  main.append(panel);
  if (LOCAL_ONLY) {
    localStoragePanel(main);
    return;
  }
  const privacy = el('section', 'panel');
  privacy.append(
    el('h2', '', 'Privacy & release status'),
    el(
      'p',
      '',
      'This early version keeps private data in memory while the page is open. Private offline storage, photo uploads, backup/restore and household sharing are not available yet.',
    ),
    el(
      'p',
      'muted',
      'Core records are saved to your account. No external AI service is used.',
    ),
    button(
      'Sign out',
      () => {
        session++;
        locked = true;
        forgetPrivateState();
        app.replaceChildren(el('p', 'loading', 'Signing out…'));
        if (me.local) {
          location.reload();
        } else location.assign('/cdn-cgi/access/logout');
      },
      'secondary',
    ),
  );
  main.append(privacy);
}
function screenUrl(next: string) {
  return LOCAL_ONLY ? '#/' + next : '/' + next;
}
function readScreen() {
  return LOCAL_ONLY
    ? location.hash.replace(/^#\/?/, '') || 'today'
    : location.pathname.slice(1) || 'today';
}
window.addEventListener('hashchange', () => {
  if (LOCAL_ONLY) {
    screen = readScreen();
    render();
  }
});
window.addEventListener('popstate', () => {
  screen = readScreen();
  render();
});
screen = readScreen();
void load();

let checkingSession = false;
async function checkSession() {
  if (LOCAL_ONLY || !activeAccount || loading || locked || checkingSession)
    return;
  checkingSession = true;
  try {
    const profile = await api<Me>('/me');
    if (activeAccount && profile.id !== activeAccount) lockSession();
  } catch {
    /* api handles expired identity without retaining private screens */
  } finally {
    checkingSession = false;
  }
}
window.addEventListener('focus', () => void checkSession());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void checkSession();
});

function localStoragePanel(main: HTMLElement) {
  const panel = el('section', 'panel');
  const status = el('p', 'small muted');
  panel.append(
    el('h2', '', 'Device storage & backup'),
    el(
      'p',
      '',
      'Your wardrobe, photos and wear history are saved in this browser on this device. They are not uploaded or automatically shared with your phone or laptop.',
    ),
    el(
      'p',
      'warning',
      'Clearing website data can erase your wardrobe. Keep an exported backup somewhere safe. Backup files include your private photos and notes and are not encrypted.',
    ),
    status,
  );
  void navigator.storage
    ?.estimate()
    .then((value) => {
      if (status.isConnected)
        status.textContent = `Storage used: ${((value.usage ?? 0) / 1048576).toFixed(1)} MB (browser estimate).`;
    })
    .catch(() => {});
  panel.append(
    button(
      'Request persistent storage',
      async () => {
        try {
          const granted = await navigator.storage?.persist?.();
          status.textContent = granted
            ? 'Persistent storage granted. Keep backups too; clearing website data still removes it.'
            : 'Persistence was not granted. Install to your Home Screen and use the app regularly; keep backups.';
        } catch {
          status.textContent =
            'Persistence could not be requested. Keep exported backups.';
        }
      },
      'secondary',
    ),
  );
  panel.append(
    button('Export backup', async () => {
      try {
        const text = await exportBackup();
        const url = URL.createObjectURL(
          new Blob([text], { type: 'application/json' }),
        );
        const link = el('a');
        link.href = url;
        link.download =
          'spare-oom-' +
          new Date().toISOString().replaceAll(':', '-') +
          '.json';
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        status.textContent =
          'Backup download requested. Check that the file was saved before relying on it.';
      } catch (e) {
        message((e as Error).message, true);
      }
    }),
  );
  const restore = input('', 'file');
  restore.accept = '.json,application/json';
  panel.append(label('Backup file to restore (up to 50 MB)', restore));
  panel.append(
    button(
      'Restore backup',
      async () => {
        const file = restore.files?.[0];
        if (!file) {
          message('Choose a backup file first.', true);
          return;
        }
        if (file.size > MAX_BACKUP_BYTES) {
          message('Backup must be under 50 MB.', true);
          return;
        }
        const { d, form } = dialog('Replace this device’s wardrobe?');
        form.append(
          el(
            'p',
            '',
            'Restore replaces all current records and photos on this device. Export the current wardrobe first if you want to keep it.',
          ),
        );
        const confirm = button('Replace with backup', async () => {
          confirm.disabled = true;
          try {
            await importBackup(await file.text());
            d.close();
            forgetPrivateState();
            await load();
            message('Backup restored on this device.');
          } catch (e) {
            const error = el('p', 'form-error', (e as Error).message);
            error.setAttribute('role', 'alert');
            form.append(error);
            confirm.disabled = false;
          }
        });
        form.append(confirm);
        d.showModal();
      },
      'secondary',
    ),
  );
  panel.append(
    button(
      'Erase this device’s wardrobe',
      () => {
        const { d, form } = dialog('Erase all local data?');
        form.append(
          el(
            'p',
            '',
            'This removes the wardrobe, photos, preferences and wear history from this browser. Export a backup first to keep a copy.',
          ),
        );
        const confirm = button('Erase all local data', async () => {
          confirm.disabled = true;
          try {
            await eraseLocal();
            d.close();
            forgetPrivateState();
            await load();
            message('Local wardrobe erased.');
          } catch (e) {
            message((e as Error).message, true);
            confirm.disabled = false;
          }
        });
        form.append(confirm);
        d.showModal();
      },
      'quiet',
    ),
  );
  panel.append(
    el(
      'p',
      'small muted',
      'Offline loading works after opening the built app online once. On iPhone, use Safari → Share → Add to Home Screen. This MVP supports one wardrobe per browser profile, up to 1,000 items and 50 MB backups. There is no app lock; anyone using this browser profile can open it.',
    ),
  );
  main.append(panel);
}
if (LOCAL_ONLY && import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker
    .register(import.meta.env.BASE_URL + 'sw.js')
    .catch(() =>
      message(
        'Offline loading could not be enabled. Your on-device records are still saved.',
        true,
      ),
    );
}
