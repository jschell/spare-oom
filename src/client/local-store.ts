import { z } from 'zod';
import {
  itemSchema,
  logSchema,
  combinationSchema,
  preferencesSchema,
  feedbackSchema,
  mutationSchema,
  suggestionSchema,
  dateSchema,
  uuid,
  defaults,
  localDate,
  type Kind,
  type Entity,
  type Preferences,
  type Item,
  type DailyLog,
  type Combination,
  type Feedback,
} from '../shared/schemas';
import { suggest } from '../recommendations/engine';

export const LOCAL_ONLY = import.meta.env.VITE_LOCAL_ONLY === 'true';
export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;
const schemas = {
  items: itemSchema,
  'daily-logs': logSchema,
  combinations: combinationSchema,
  preferences: preferencesSchema,
  feedback: feedbackSchema,
};
const kinds = Object.keys(schemas) as Kind[];
const rowSchema = z
  .object({
    key: z.string(),
    kind: z.enum([
      'items',
      'daily-logs',
      'combinations',
      'preferences',
      'feedback',
    ]),
    id: z.string(),
    revision: z.number().int().positive(),
    sequence: z.number().int().nonnegative(),
    deleted: z.boolean(),
    data: z.unknown(),
  })
  .strict();
type Row = z.infer<typeof rowSchema>;
type Meta = {
  generation: string;
  sequence: number;
  receipts: { id: string; body: string; key: string; revision: number }[];
};
const backupSchema = z
  .object({
    format: z.literal('spare-oom-local'),
    version: z.literal(1),
    exportedAt: z.string().datetime(),
    records: z.array(rowSchema).max(12000),
  })
  .strict();
let dbPromise: Promise<IDBDatabase> | undefined;
let generation: string | undefined;
export function database() {
  return (dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('spare-oom-local-v1', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('records', { keyPath: 'key' });
      request.result.createObjectStore('meta');
    };
    request.onerror = () => {
      dbPromise = undefined;
      reject(
        new Error(
          'Device storage could not open. Use a normal browser window with storage enabled.',
        ),
      );
    };
    request.onblocked = () => {
      dbPromise = undefined;
      reject(new Error('Close other Spare Oom tabs and try again.'));
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
  }));
}
function validateRow(row: Row): Row {
  if (row.key !== row.kind + '/' + row.id)
    throw new Error('Invalid backup record key.');
  if (row.kind === 'preferences') {
    if (row.id !== 'me') throw new Error('Invalid preferences ID.');
  } else if (row.kind === 'daily-logs') dateSchema.parse(row.id);
  else uuid.parse(row.id);
  if (row.deleted) {
    if (row.kind !== 'combinations') throw new Error('Invalid deleted record.');
    return { ...row, data: {} };
  }
  const data = schemas[row.kind].parse(row.data);
  if (row.kind === 'items') {
    const photo = (data as Item).attributes.localPhoto;
    if (
      photo !== undefined &&
      (typeof photo !== 'string' ||
        photo.length > 3_000_000 ||
        !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(photo))
    )
      throw new Error('Invalid local photo.');
  }
  return { ...row, data };
}
function relationships(rows: Row[]) {
  const ids = new Set(
    rows.filter((r) => r.kind === 'items' && !r.deleted).map((r) => r.id),
  );
  const preferences = (rows.find((r) => r.kind === 'preferences')?.data ?? {
    ...defaults,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }) as Preferences;
  for (const row of rows.filter((r) => !r.deleted)) {
    if (['daily-logs', 'combinations', 'feedback'].includes(row.kind)) {
      const refs = (row.data as DailyLog).itemIds;
      if (refs.some((id) => !ids.has(id)))
        throw new Error(
          'A referenced item is missing. Reload and review your selection.',
        );
    }
    if (row.kind === 'daily-logs') {
      const log = row.data as DailyLog;
      if (!log.itemIds.length && log.coverage === 'partial')
        throw new Error('Choose items or explicitly mark the day complete.');
    }
  }
  if (
    [...preferences.likedPairs, ...preferences.avoidedPairs].some(
      (p) => p[0] === p[1] || p.some((id) => !ids.has(id)),
    )
  )
    throw new Error('Pairing preferences must reference two existing items.');
}
async function snapshot() {
  const db = await database();
  return new Promise<{ rows: Row[]; meta: Meta }>((resolve, reject) => {
    const tx = db.transaction(['records', 'meta'], 'readonly');
    const rows = tx.objectStore('records').getAll();
    const meta = tx.objectStore('meta').get('state');
    tx.oncomplete = () => {
      const state: Meta = meta.result ?? {
        generation: 'initial',
        sequence: 0,
        receipts: [],
      };
      generation ??= state.generation;
      if (generation !== state.generation) {
        reject(
          new Error(
            'The wardrobe was restored or erased in another tab. Reload this app.',
          ),
        );
        return;
      }
      resolve({ rows: rows.result as Row[], meta: state });
    };
    tx.onabort = tx.onerror = () =>
      reject(tx.error ?? new Error('Could not read device storage.'));
  });
}
export async function localApi<T>(
  path: string,
  body?: unknown,
  method = body ? 'POST' : 'GET',
): Promise<T> {
  const url = new URL(path, 'https://local.invalid');
  const { rows } = await snapshot();
  const list = <D>(kind: Kind) =>
    rows.filter((r) => r.kind === kind && !r.deleted) as Entity<D>[];
  const pref = rows.find((r) => r.kind === 'preferences');
  const preferences = (pref?.data ?? {
    ...defaults,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }) as Preferences;
  if (path === '/me' && method === 'GET')
    return {
      id: 'device',
      preferences,
      revision: pref?.revision ?? 0,
      local: false,
    } as T;
  if (path === '/suggestions' && method === 'POST')
    return suggest({
      request: suggestionSchema.parse(body),
      preferences,
      items: list<Item>('items'),
      logs: list<DailyLog>('daily-logs'),
      combinations: list<Combination>('combinations'),
      feedback: list<Feedback>('feedback'),
    }) as T;
  const match = url.pathname.match(
    /^\/(items|daily-logs|combinations|feedback)(?:\/([^/]+))?$/,
  );
  const kind = path === '/me' ? 'preferences' : (match?.[1] as Kind);
  const id = path === '/me' ? 'me' : match?.[2];
  if (!kinds.includes(kind))
    throw new Error('This feature is not available on this device.');
  if (method === 'GET' && !id) {
    const all = list(kind)
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .filter((r) => r.id > (url.searchParams.get('after') ?? ''));
    const limit = Math.max(
      1,
      Math.min(100, Number(url.searchParams.get('limit')) || 100),
    );
    return {
      records: all.slice(0, limit),
      next: all.length > limit ? all[limit - 1].id : null,
    } as T;
  }
  if (!id || !['PUT', 'PATCH', 'DELETE'].includes(method))
    throw new Error('Unsupported device operation.');
  if (method === 'DELETE' && kind !== 'combinations')
    throw new Error('Archive items to preserve their wear history.');
  const mutation = mutationSchema.parse(body);
  const payloadBytes = new TextEncoder().encode(
    JSON.stringify({ kind, id, method, ...mutation }),
  );
  const payload = Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', payloadBytes)),
    (b) => b.toString(16).padStart(2, '0'),
  ).join('');
  const db = await database();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(['records', 'meta'], 'readwrite');
    const records = tx.objectStore('records');
    const stateStore = tx.objectStore('meta');
    const all = records.getAll();
    const state = stateStore.get('state');
    let result: Row;
    let failure: Error | undefined;
    state.onsuccess = () => {
      try {
        const meta: Meta = state.result ?? {
          generation: 'initial',
          sequence: 0,
          receipts: [],
        };
        if (meta.generation !== generation)
          throw new Error(
            'The wardrobe changed in another tab. Reload before saving.',
          );
        const receipt = meta.receipts.find((r) => r.id === mutation.mutationId);
        if (receipt) {
          if (receipt.body !== payload)
            throw new Error(
              'This save ID has already been used. Reopen the editor.',
            );
          const saved = (all.result as Row[]).find(
            (r) => r.key === receipt.key,
          );
          if (!saved || saved.revision !== receipt.revision)
            throw new Error(
              'This save already completed, and the record changed again. Reload to review it.',
            );
          result = saved;
          return;
        }
        const currentRows = all.result as Row[];
        const key = kind + '/' + id;
        const old = currentRows.find((r) => r.key === key);
        if ((old?.revision ?? 0) !== mutation.baseRevision)
          throw new Error(
            'This record changed in another tab. Close the editor and reload before saving.',
          );
        result = validateRow({
          key,
          kind,
          id,
          revision: (old?.revision ?? 0) + 1,
          sequence: meta.sequence + 1,
          deleted: method === 'DELETE',
          data: mutation.data,
        });
        const next = [...currentRows.filter((r) => r.key !== key), result];
        if (
          next.length > 12000 ||
          next.filter((r) => r.kind === 'items').length > 1000
        )
          throw new Error(
            'This MVP supports up to 1,000 items and 12,000 total records.',
          );
        if (kind === 'daily-logs' && id > localDate(preferences.timezone))
          throw new Error('Future dates are for plans, not recorded wear.');
        relationships(next);
        if (
          new Blob([
            JSON.stringify({
              format: 'spare-oom-local',
              version: 1,
              exportedAt: new Date().toISOString(),
              records: next,
            }),
          ]).size > MAX_BACKUP_BYTES
        )
          throw new Error(
            'This wardrobe reached the MVP’s 50 MB backup limit. Remove an item photo before adding more.',
          );
        records.put(result);
        stateStore.put(
          {
            generation: meta.generation,
            sequence: result.sequence,
            receipts: [
              ...meta.receipts,
              {
                id: mutation.mutationId,
                body: payload,
                key: result.key,
                revision: result.revision,
              },
            ].slice(-100),
          } satisfies Meta,
          'state',
        );
      } catch (error) {
        failure =
          error instanceof DOMException
            ? new Error(
                error.name === 'QuotaExceededError'
                  ? 'Device storage is full. Export a backup and free some space before trying again.'
                  : 'Save failed. Your changes have not been confirmed.',
              )
            : (error as Error);
        try {
          tx.abort();
        } catch {
          /* An interrupted transaction may already be aborted. */
        }
      }
    };
    tx.oncomplete = () => resolve(result as T);
    tx.onabort = tx.onerror = () =>
      reject(
        failure ??
          new Error(
            tx.error?.name === 'QuotaExceededError'
              ? 'Device storage is full. Export a backup and free some space before trying again.'
              : 'Save failed. Your changes have not been confirmed.',
          ),
      );
  });
}
export async function exportBackup() {
  const { rows } = await snapshot();
  const text = JSON.stringify({
    format: 'spare-oom-local',
    version: 1,
    exportedAt: new Date().toISOString(),
    records: rows,
  });
  if (new Blob([text]).size > MAX_BACKUP_BYTES)
    throw new Error('Backup exceeds this MVP’s 50 MB export limit.');
  return text;
}
export async function importBackup(text: string) {
  if (new Blob([text]).size > MAX_BACKUP_BYTES)
    throw new Error('Backup must be under 50 MB.');
  const backup = backupSchema.parse(JSON.parse(text));
  const rows = backup.records.map(validateRow);
  if (
    new Set(rows.map((r) => r.key)).size !== rows.length ||
    rows.filter((r) => r.kind === 'items').length > 1000
  )
    throw new Error('Backup has duplicate records or too many items.');
  relationships(rows);
  await snapshot();
  await replaceAll(rows);
}
export async function eraseLocal() {
  await replaceAll([]);
}
async function replaceAll(rows: Row[]) {
  const db = await database();
  const nextGeneration = crypto.randomUUID();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['records', 'meta'], 'readwrite');
    const state = tx.objectStore('meta').get('state');
    let failure: Error | undefined;
    state.onsuccess = () => {
      if (
        generation !== undefined &&
        (state.result?.generation ?? 'initial') !== generation
      ) {
        failure = new Error(
          'The wardrobe changed in another tab. Reload before replacing it.',
        );
        tx.abort();
        return;
      }
      try {
        const store = tx.objectStore('records');
        store.clear();
        rows.forEach((r) => store.put(r));
        tx.objectStore('meta').put(
          {
            generation: nextGeneration,
            sequence: Math.max(0, ...rows.map((r) => r.sequence)),
            receipts: [],
          } satisfies Meta,
          'state',
        );
      } catch {
        failure = new Error(
          'Restore failed. The previous wardrobe is still saved.',
        );
        try {
          tx.abort();
        } catch {
          /* Already aborted. */
        }
      }
    };
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () =>
      reject(
        failure ??
          new Error('Restore failed. The previous wardrobe is still saved.'),
      );
  });
  generation = nextGeneration;
}
