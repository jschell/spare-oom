import { SignJWT, jwtVerify, errors } from 'jose';
import { z } from 'zod';
import { ApiError } from './errors';
import { hydrate } from './repository';
const cursorSchema = z.object({
  owner: z.string(),
  phase: z.enum(['inventory', 'events', 'tail']),
  upper: z.number().int().min(0),
  after: z.number().int().min(0),
  kind: z.string(),
  id: z.string(),
});
type Cursor = z.infer<typeof cursorSchema>;
export async function syncPage(
  db: D1Database,
  owner: string,
  secret: string,
  cursor: string | null,
  limit = 50,
) {
  if (!secret || secret.length < 32)
    throw new ApiError(
      503,
      'SYNC_NOT_CONFIGURED',
      'Synchronization is not configured.',
    );
  const key = new TextEncoder().encode(secret);
  const sequence = async () =>
    Number(
      (await db
        .prepare('SELECT sequence FROM accounts WHERE id=?')
        .bind(owner)
        .first<{ sequence: number }>())!.sequence,
    );
  const sign = (value: Cursor) =>
    new SignJWT(value)
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience('spare-oom:sync:v1')
      .setIssuedAt()
      .setExpirationTime('30d')
      .sign(key);
  let state: Cursor;
  if (cursor) {
    try {
      const { payload } = await jwtVerify(cursor, key, {
        algorithms: ['HS256'],
        audience: 'spare-oom:sync:v1',
      });
      state = cursorSchema.parse(payload);
      if (state.owner !== owner) throw new Error('account mismatch');
    } catch (e) {
      if (e instanceof errors.JWTExpired)
        throw new ApiError(
          410,
          'SYNC_RESET_REQUIRED',
          'Synchronization expired. Reconcile without discarding pending edits.',
        );
      throw new ApiError(
        422,
        'INVALID_CURSOR',
        'Invalid synchronization cursor.',
      );
    }
  } else
    state = {
      owner,
      phase: 'inventory',
      upper: await sequence(),
      after: 0,
      kind: '',
      id: '',
    };
  if (state.phase === 'tail')
    state = { ...state, phase: 'events', upper: await sequence() };
  if (state.phase === 'inventory') {
    const { results } = await db
      .prepare(
        'SELECT * FROM entities WHERE owner_id=? AND deleted=0 AND (kind>? OR (kind=? AND id>?)) ORDER BY kind,id LIMIT ?',
      )
      .bind(owner, state.kind, state.kind, state.id, limit + 1)
      .all<{
        kind: string;
        id: string;
        revision: number;
        payload: string;
        deleted: number;
        sequence: number;
      }>();
    const page = results.slice(0, limit);
    const more = results.length > limit;
    const last = page.at(-1);
    const next: Cursor = more
      ? { ...state, kind: last!.kind, id: last!.id }
      : {
          ...state,
          phase: 'events',
          after: state.upper,
          upper: await sequence(),
          kind: '',
          id: '',
        };
    return {
      mode: 'reconcile',
      records: page.map((row) => ({ kind: row.kind, ...hydrate(row) })),
      events: [],
      upperSequence: state.upper,
      metadataComplete: false,
      nextCursor: await sign(next),
    };
  }
  const { results } = await db
    .prepare(
      'SELECT * FROM change_journal WHERE owner_id=? AND sequence>? AND sequence<=? ORDER BY sequence LIMIT ?',
    )
    .bind(owner, state.after, state.upper, limit + 1)
    .all<{
      kind: string;
      entity_id: string;
      sequence: number;
      revision: number;
      action: string;
    }>();
  const rows = results.slice(0, limit);
  const events = [];
  for (const row of rows) {
    const entity = await db
      .prepare('SELECT * FROM entities WHERE owner_id=? AND kind=? AND id=?')
      .bind(owner, row.kind, row.entity_id)
      .first<{
        id: string;
        revision: number;
        payload: string;
        deleted: number;
        sequence: number;
      }>();
    events.push({ ...row, entity: entity ? hydrate(entity) : null });
  }
  const more = results.length > limit;
  const next: Cursor = {
    ...state,
    phase: more ? 'events' : 'tail',
    after: more ? rows.at(-1)!.sequence : state.upper,
  };
  return {
    mode: 'incremental',
    records: [],
    events,
    upperSequence: state.upper,
    metadataComplete: !more,
    nextCursor: await sign(next),
  };
}
