import { z } from 'zod';
import {
  defaults,
  localDate,
  dateSchema,
  uuid,
  itemSchema,
  logSchema,
  combinationSchema,
  preferencesSchema,
  feedbackSchema,
  mutationSchema,
  suggestionSchema,
  type Kind,
  type Item,
  type DailyLog,
  type Combination,
  type Feedback,
  type Preferences,
} from '../shared/schemas';
import { suggest, fingerprint } from '../recommendations/engine';
import { Repository, hash } from './repository';
import { ApiError } from './errors';
import { syncPage } from './sync';
export interface Env {
  SYNC_SECRET: string;
  DB: D1Database;
  ASSETS?: Fetcher;
  APP_ORIGIN: string;
  ACCESS_ISSUER: string;
  ACCESS_AUDIENCE: string;
  ALLOWED_SUBJECTS: string;
}
export type Identity = { issuer: string; subject: string };
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
export async function readJson(request: Request) {
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json')
    throw new ApiError(415, 'CONTENT_TYPE', 'Send application/json.');
  const reader = request.body?.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 65536) {
        await reader.cancel();
        throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request exceeds 64 KiB.');
      }
      chunks.push(value);
    }
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.length;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new ApiError(422, 'INVALID_JSON', 'Request is not valid JSON.');
  }
}
export async function handle(
  request: Request,
  env: Env,
  identity: Identity,
  local = false,
) {
  const url = new URL(request.url),
    path = url.pathname.slice('/api/v1'.length),
    method = request.method;
  if (
    !['GET', 'HEAD'].includes(method) &&
    (request.headers.get('Origin') !== env.APP_ORIGIN ||
      request.headers.get('Sec-Fetch-Site') === 'cross-site')
  )
    throw new ApiError(
      403,
      'ORIGIN_MISMATCH',
      'Open the app at its configured address before saving.',
    );
  const owner = await hash(identity.issuer + '\0' + identity.subject);
  const expectedAccount = request.headers.get('X-Account-Id');
  if (
    expectedAccount &&
    expectedAccount !== owner &&
    !(path === '/me' && method === 'GET')
  )
    throw new ApiError(
      409,
      'ACCOUNT_CHANGED',
      'The signed-in account changed. Reload before continuing.',
    );

  await env.DB.prepare(
    'INSERT OR IGNORE INTO accounts(id,issuer,subject) VALUES(?,?,?)',
  )
    .bind(owner, identity.issuer, identity.subject)
    .run();
  const repo = new Repository(env.DB, owner);
  const pref = await repo.get<Preferences>('preferences', 'me');
  const preferences = preferencesSchema.parse(pref?.data ?? defaults);
  if (path === '/me' && method === 'GET')
    return json({
      id: owner,
      preferences,
      revision: pref?.revision ?? 0,
      local,
      fixture: local ? identity.subject : undefined,
      capabilities: {
        photos: false,
        offline: false,
        sharing: false,
        backup: false,
      },
    });
  if (path === '/sync' && method === 'GET') {
    const limit = z.coerce
      .number()
      .int()
      .min(1)
      .max(100)
      .parse(url.searchParams.get('limit') ?? 50);
    return json(
      await syncPage(
        env.DB,
        owner,
        env.SYNC_SECRET,
        url.searchParams.get('cursor'),
        limit,
      ),
    );
  }
  if (path === '/suggestions' && method === 'POST') {
    const query = suggestionSchema.parse(await readJson(request));
    return json(
      suggest({
        request: query,
        preferences,
        items: await repo.all<Item>('items', 1000),
        logs: await repo.all<DailyLog>('daily-logs'),
        combinations: await repo.all<Combination>('combinations'),
        feedback: await repo.all<Feedback>('feedback'),
      }),
    );
  }
  if (path === '/insights' && method === 'GET') {
    const logs = await repo.all<DailyLog>('daily-logs');
    const counts: Record<string, number> = {};
    for (const l of logs)
      for (const id of l.data.itemIds) counts[id] = (counts[id] ?? 0) + 1;
    return json({
      counts,
      completeDays: logs.filter((l) => l.data.coverage === 'complete').length,
      partialDays: logs.filter((l) => l.data.coverage === 'partial').length,
      disclosure:
        'Counts describe recorded wears. Days without a log are unknown.',
    });
  }
  const match = path.match(
    /^\/(items|daily-logs|combinations|feedback)(?:\/([^/]+))?$/,
  );
  const profile = path === '/me';
  if (match || profile) {
    const kind = (profile ? 'preferences' : match![1]) as Kind;
    let id = profile ? 'me' : match![2];
    if (id && !profile) {
      if (kind === 'daily-logs') dateSchema.parse(id);
      else uuid.parse(id);
    }
    if (method === 'GET') {
      if (!id) {
        const limit = z.coerce
          .number()
          .int()
          .min(1)
          .max(100)
          .parse(url.searchParams.get('limit') ?? 50);
        const after = url.searchParams.get('after') ?? '';
        if (after.length > 100)
          throw new ApiError(422, 'INVALID_CURSOR', 'Invalid page cursor.');
        const values = await repo.list(kind, after, limit + 1);
        return json({
          records: values.slice(0, limit),
          next: values.length > limit ? values[limit - 1].id : null,
        });
      }
      const row = await repo.get(kind, id);
      if (!row || row.deleted)
        throw new ApiError(404, 'NOT_FOUND', 'Record not found.');
      return json(row);
    }
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
      if (profile && method !== 'PATCH')
        throw new ApiError(
          503,
          'FEATURE_NOT_READY',
          'Account deletion is not available yet.',
        );
      if (method === 'DELETE' && kind !== 'combinations')
        throw new ApiError(
          503,
          'FEATURE_NOT_READY',
          'Removal is not available yet. Edit the record instead.',
        );

      if (!id && method !== 'POST')
        throw new ApiError(
          405,
          'METHOD_NOT_ALLOWED',
          'Use POST to create a record.',
        );
      if (kind === 'items' && method === 'DELETE')
        throw new ApiError(
          422,
          'ARCHIVE_INSTEAD',
          'Archive this item to preserve its history. Permanent deletion is not available yet.',
        );
      const input = mutationSchema.parse(await readJson(request));
      if (!id)
        throw new ApiError(
          422,
          'ID_REQUIRED',
          'Create using a client-generated UUID in the record URL.',
        );
      if (method === 'POST' && input.baseRevision !== 0)
        throw new ApiError(
          422,
          'INVALID_REVISION',
          'New records use revision zero.',
        );
      const schema = {
        items: itemSchema,
        'daily-logs': logSchema,
        combinations: combinationSchema,
        preferences: preferencesSchema,
        feedback: feedbackSchema,
      }[kind];
      const data = method === 'DELETE' ? {} : schema.parse(input.data);
      if (kind === 'daily-logs' && method !== 'DELETE') {
        if (id > localDate(preferences.timezone))
          throw new ApiError(
            422,
            'FUTURE_WEAR',
            'Future dates are for plans, not recorded wear.',
          );
        const log = data as DailyLog;
        if (!log.itemIds.length && log.coverage === 'partial')
          throw new ApiError(
            422,
            'EMPTY_DRAFT',
            'Choose items or explicitly mark this day complete with nothing tracked.',
          );
      }
      if (kind === 'feedback' && method !== 'DELETE') {
        // One canonical feedback ID per exact item set; explicit opposite feedback updates it.
        const canonical = await hash(fingerprint((data as Feedback).itemIds));
        if (
          id !==
          canonical.slice(0, 8) +
            '-' +
            canonical.slice(8, 12) +
            '-4' +
            canonical.slice(13, 16) +
            '-a' +
            canonical.slice(17, 20) +
            '-' +
            canonical.slice(20, 32)
        )
          throw new ApiError(
            422,
            'INVALID_FEEDBACK_ID',
            'Feedback ID must identify the exact item set.',
          );
      }
      const result = await repo.mutate(
        kind,
        id,
        input.mutationId,
        input.baseRevision,
        data,
        method === 'DELETE',
      );
      return json(result);
    }
    throw new ApiError(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
  }
  if (
    path.startsWith('/media') ||
    path.startsWith('/exports') ||
    path.startsWith('/imports')
  )
    throw new ApiError(
      503,
      'FEATURE_NOT_READY',
      'This feature has not passed its release checks.',
    );
  throw new ApiError(404, 'NOT_FOUND', 'Route not found.');
}
export async function safe(action: () => Promise<Response>) {
  const requestId = crypto.randomUUID();
  try {
    return await action();
  } catch (error) {
    if (error instanceof z.ZodError)
      return json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: error.issues[0]?.message ?? 'Review the entered values.',
            fieldErrors: error.flatten().fieldErrors,
            requestId,
          },
        },
        422,
      );
    if (error instanceof ApiError)
      return json(
        { error: { code: error.code, message: error.message, requestId } },
        error.status,
      );
    console.error(JSON.stringify({ requestId, code: 'INTERNAL_ERROR' }));
    return json(
      {
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Unable to complete the request. Your draft has been kept.',
          requestId,
        },
      },
      500,
    );
  }
}
