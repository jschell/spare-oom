import { readFileSync, readdirSync } from 'node:fs';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { handle, safe, type Env } from '../src/server/app';
import { hash, Repository } from '../src/server/repository';
import { enqueue, claim, finish, pendingDispatch } from '../src/server/jobs';
import { id, item } from './helpers';
let mf: Miniflare, db: D1Database;
const origin = 'https://wardrobe.test';
const identity = (subject: string) => ({ issuer: 'test', subject });
async function api(
  subject: string,
  path: string,
  data?: unknown,
  method = data ? 'PUT' : 'GET',
  sentOrigin = origin,
) {
  const req = new Request(origin + '/api/v1' + path, {
    method,
    headers: { Origin: sentOrigin, 'Content-Type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
  });
  return safe(() =>
    handle(req, { DB: db, APP_ORIGIN: origin } as Env, identity(subject)),
  );
}
const mutation = (
  data: unknown,
  baseRevision = 0,
  mutationId = crypto.randomUUID(),
) => ({ data, baseRevision, mutationId });
beforeAll(async () => {
  mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: 'export default {fetch(){return new Response("ok")}}',
      compatibilityDate: '2026-12-25',
      d1Databases: ['DB'],
    }),
  );
  db = (await mf.getD1Database('DB')) as unknown as D1Database;
  const sql = readdirSync('migrations')
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => readFileSync('migrations/' + f, 'utf8'))
    .join('\n')
    .replace(/^--.*$/gm, '');
  const triggers: string[] = [];
  const rest = sql.replace(/CREATE TRIGGER[\s\S]*?\nEND;/g, (t) => {
    triggers.push(t);
    return '';
  });
  const statements = [
    ...rest
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean),
    ...triggers,
  ];
  await db.batch(statements.map((s) => db.prepare(s)));
});
afterAll(async () => {
  await mf.dispose();
});
describe('D1-compatible API integration', () => {
  it('isolates reads, lists, updates and references between two accounts', async () => {
    expect(
      (await api('alice', '/items/' + id(1), mutation(item(1).data))).status,
    ).toBe(200);
    expect((await api('bob', '/items/' + id(1))).status).toBe(404);
    expect(
      ((await (await api('bob', '/items')).json()) as any).records,
    ).toEqual([]);
    expect(
      (await api('bob', '/items/' + id(1), mutation(item(1).data, 1))).status,
    ).toBe(404);
    expect(
      (
        await api(
          'bob',
          '/daily-logs/2026-12-20',
          mutation({ itemIds: [id(1)], coverage: 'complete' }),
        )
      ).status,
    ).toBe(422);
  });
  it('replays an old receipt before checking a newer revision; reused IDs fail', async () => {
    const body = mutation(item(2).data);
    const first = await (await api('alice', '/items/' + id(2), body)).json();
    expect(
      (
        await api(
          'alice',
          '/items/' + id(2),
          mutation({ ...item(2).data, name: 'Updated' }, 1),
        )
      ).status,
    ).toBe(200);
    expect(await (await api('alice', '/items/' + id(2), body)).json()).toEqual(
      first,
    );
    expect(
      (
        await api('alice', '/items/' + id(2), {
          ...body,
          data: { ...item(2).data, name: 'Different' },
        })
      ).status,
    ).toBe(409);
  });
  it('rolls back entity, receipt and journal on stale CAS and admits one concurrent writer', async () => {
    await api('cas', '/items/' + id(3), mutation(item(3).data));
    const owner = await hash('test\0cas');
    const before = await db
      .prepare('SELECT sequence FROM accounts WHERE id=?')
      .bind(owner)
      .first<any>();
    const bodies = [
      mutation({ ...item(3).data, name: 'One' }, 1),
      mutation({ ...item(3).data, name: 'Two' }, 1),
    ];
    const responses = await Promise.all(
      bodies.map((b) => api('cas', '/items/' + id(3), b)),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(
      await db
        .prepare('SELECT sequence FROM accounts WHERE id=?')
        .bind(owner)
        .first(),
    ).toEqual({ sequence: before.sequence + 1 });
    expect(
      (
        await db
          .prepare(
            'SELECT count(*) AS n FROM mutation_receipts WHERE owner_id=?',
          )
          .bind(owner)
          .first<any>()
      ).n,
    ).toBe(2);
    expect(
      (
        await db
          .prepare('SELECT count(*) AS n FROM change_journal WHERE owner_id=?')
          .bind(owner)
          .first<any>()
      ).n,
    ).toBe(2);
  });
  it('logs archived/unavailable owned items historically and prevents future/empty partial logs', async () => {
    await api(
      'history',
      '/items/' + id(4),
      mutation(item(4, { archived: true, status: 'laundry' }).data),
    );
    const body = mutation({ itemIds: [id(4)], coverage: 'partial' });
    expect((await api('history', '/daily-logs/2026-01-01', body)).status).toBe(
      200,
    );
    expect(
      (
        await api(
          'history',
          '/daily-logs/2999-01-01',
          mutation({ itemIds: [id(4)] }),
        )
      ).status,
    ).toBe(422);
    expect(
      (
        await api(
          'history',
          '/daily-logs/2026-02-01',
          mutation({ itemIds: [], coverage: 'partial' }),
        )
      ).status,
    ).toBe(422);
    expect(
      (
        await api(
          'history',
          '/daily-logs/2026-02-01',
          mutation({ itemIds: [], coverage: 'complete' }),
        )
      ).status,
    ).toBe(200);
    expect(
      ((await (await api('history', '/insights')).json()) as any).counts[id(4)],
    ).toBe(1);
  });
  it('rejects cross-origin writes and invalid schemas with no side effects', async () => {
    expect(
      (
        await api(
          'alice',
          '/items/' + id(5),
          mutation(item(5).data),
          'PUT',
          'https://evil.test',
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await api(
          'alice',
          '/items/' + id(5),
          mutation({ ...item(5).data, owner: 'bob' }),
        )
      ).status,
    ).toBe(422);
    expect((await api('alice', '/items/' + id(5))).status).toBe(404);
  });
  it('commits job plus outbox atomically and rejects stale/duplicate/canceled leases', async () => {
    await api('jobs', '/me');
    const owner = await hash('test\0jobs');
    await enqueue(db, owner, 'job-1', 'test');
    expect((await pendingDispatch(db, 0)).results).toHaveLength(1);
    expect(await claim(db, 'job-1', 'first', 1000)).toBeTruthy();
    expect(await claim(db, 'job-1', 'duplicate', 1001)).toBeNull();
    expect(await claim(db, 'job-1', 'recovered', 121000)).toBeTruthy();
    expect(await finish(db, 'job-1', 'first', 121001)).toBeNull();
    await db
      .prepare('UPDATE jobs SET canceled=1 WHERE id=?')
      .bind('job-1')
      .run();
    expect(await finish(db, 'job-1', 'recovered', 121001)).toBeNull();
    expect((await pendingDispatch(db, 121001)).results).toHaveLength(1);
  });
  it('guards reference validation inside the mutation transaction, not only before it', async () => {
    const owner = await hash('test\0alice');
    const repo = new Repository(db, owner);
    const before = (
      await db
        .prepare('SELECT sequence FROM accounts WHERE id=?')
        .bind(owner)
        .first<any>()
    ).sequence;
    await expect(
      repo.mutate('combinations', id(8), crypto.randomUUID(), 0, {
        name: 'Invalid',
        itemIds: [id(999)],
      }),
    ).rejects.toMatchObject({ code: 'INVALID_ITEM_REFERENCE' });
    expect(
      (
        await db
          .prepare('SELECT sequence FROM accounts WHERE id=?')
          .bind(owner)
          .first<any>()
      ).sequence,
    ).toBe(before);
  });
});

describe('fixed-boundary synchronization', () => {
  it('reconciles account-scoped inventory and replays a mutation between pages', async () => {
    const ownerName = 'sync';
    await api(ownerName, '/items/' + id(20), mutation(item(20).data));
    await api(ownerName, '/items/' + id(21), mutation(item(21).data));
    const owner = await hash('test\0' + ownerName);
    const { syncPage } = await import('../src/server/sync');
    const secret = 'test-synchronization-secret-at-least-32';
    const first = await syncPage(db, owner, secret, null, 1);
    expect(first.records).toHaveLength(1);
    expect(first.metadataComplete).toBe(false);
    await api(
      ownerName,
      '/items/' + id(20),
      mutation({ ...item(20).data, name: 'Changed between pages' }, 1),
    );
    const second = await syncPage(db, owner, secret, first.nextCursor, 1);
    expect(second.records).toHaveLength(1);
    const catchup = await syncPage(db, owner, secret, second.nextCursor, 1);
    expect(catchup.events).toHaveLength(1);
    expect(catchup.events[0].entity?.revision).toBe(2);
    expect(catchup.metadataComplete).toBe(true);
    await expect(
      syncPage(db, await hash('test\0bob'), secret, first.nextCursor, 1),
    ).rejects.toMatchObject({ code: 'INVALID_CURSOR' });
    await expect(
      syncPage(db, owner, secret, first.nextCursor.slice(0, -4) + 'xxxx', 1),
    ).rejects.toMatchObject({ code: 'INVALID_CURSOR' });
  });
  it('fixes the incremental upper boundary and hydrates current revisions honestly', async () => {
    await api('boundary', '/items/' + id(30), mutation(item(30).data));
    const owner = await hash('test\0boundary');
    const { syncPage } = await import('../src/server/sync');
    const secret = 'test-synchronization-secret-at-least-32';
    const inventory = await syncPage(db, owner, secret, null, 100);
    const initial = await syncPage(
      db,
      owner,
      secret,
      inventory.nextCursor,
      100,
    );
    await api(
      'boundary',
      '/items/' + id(30),
      mutation({ ...item(30).data, name: 'Revision 2' }, 1),
    );
    await api('boundary', '/items/' + id(31), mutation(item(31).data));
    const page = await syncPage(db, owner, secret, initial.nextCursor, 1);
    expect(page.metadataComplete).toBe(false);
    const high = page.upperSequence;
    await api(
      'boundary',
      '/items/' + id(30),
      mutation({ ...item(30).data, name: 'Revision 3' }, 2),
    );
    const end = await syncPage(db, owner, secret, page.nextCursor, 1);
    expect(end.upperSequence).toBe(high);
    expect(end.metadataComplete).toBe(true);
    expect(end.events.every((e) => e.sequence <= high)).toBe(true);
    const next = await syncPage(db, owner, secret, end.nextCursor, 100);
    expect(next.events.map((e) => e.entity?.revision)).toEqual([3]);
  });
});

describe('release guards', () => {
  it('never acknowledges unimplemented account or wear deletion as success', async () => {
    await api('guards', '/me');
    expect((await api('guards', '/me', mutation({}), 'DELETE')).status).toBe(
      503,
    );
    expect(
      (await api('guards', '/daily-logs/2026-12-20', mutation({}), 'DELETE'))
        .status,
    ).toBe(503);
  });
  it('rate-limits fresh writes while keeping committed receipt retries available', async () => {
    await api('limits', '/me');
    const owner = await hash('test\0limits');
    const repo = new Repository(db, owner);
    const mutationId = crypto.randomUUID();
    await repo.mutate('items', id(50), mutationId, 0, item(50).data);
    await db
      .prepare('UPDATE write_windows SET count=120 WHERE owner_id=?')
      .bind(owner)
      .run();
    await expect(
      repo.mutate('items', id(51), crypto.randomUUID(), 0, item(51).data),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED' });
    expect(
      (await repo.mutate('items', id(50), mutationId, 0, item(50).data))
        .revision,
    ).toBe(1);
  });
});

describe('synchronization recovery edges', () => {
  it('replays deletion during reconciliation as an explicit owner-scoped tombstone', async () => {
    await api('delete-sync', '/items/' + id(60), mutation(item(60).data));
    await api(
      'delete-sync',
      '/combinations/' + id(61),
      mutation({ name: 'A pairing', itemIds: [id(60)] }),
    );
    const owner = await hash('test\0delete-sync');
    const { syncPage } = await import('../src/server/sync');
    const secret = 'test-synchronization-secret-at-least-32';
    const first = await syncPage(db, owner, secret, null, 1);
    expect(first.records[0].kind).toBe('combinations');
    expect(
      (
        await api(
          'delete-sync',
          '/combinations/' + id(61),
          mutation({}, 1),
          'DELETE',
        )
      ).status,
    ).toBe(200);
    const second = await syncPage(db, owner, secret, first.nextCursor, 1);
    const catchup = await syncPage(db, owner, secret, second.nextCursor, 100);
    expect(
      catchup.events.map((e) => [
        e.action,
        e.entity?.deleted,
        e.entity?.revision,
      ]),
    ).toEqual([['delete', true, 2]]);
  });
  it('returns a reset signal on an expired cursor and fails closed without a secret', async () => {
    await api('expired-sync', '/me');
    const owner = await hash('test\0expired-sync');
    const { syncPage } = await import('../src/server/sync');
    const { SignJWT } = await import('jose');
    const secret = 'test-synchronization-secret-at-least-32';
    const token = await new SignJWT({
      owner,
      phase: 'tail',
      upper: 0,
      after: 0,
      kind: '',
      id: '',
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience('spare-oom:sync:v1')
      .setExpirationTime(0)
      .sign(new TextEncoder().encode(secret));
    await expect(syncPage(db, owner, secret, token, 10)).rejects.toMatchObject({
      status: 410,
      code: 'SYNC_RESET_REQUIRED',
    });
    await expect(syncPage(db, owner, '', null, 10)).rejects.toMatchObject({
      status: 503,
    });
  });
});

describe('session-bound first-party requests', () => {
  it('rejects a stale account context before a new-account write while keeping profile bootstrap available', async () => {
    const req = new Request(origin + '/api/v1/items/' + id(90), {
      method: 'PUT',
      headers: {
        Origin: origin,
        'Content-Type': 'application/json',
        'X-Account-Id': await hash('test\0alice'),
      },
      body: JSON.stringify(mutation(item(90).data)),
    });
    const response = await safe(() =>
      handle(req, { DB: db, APP_ORIGIN: origin } as Env, identity('bob')),
    );
    expect(response.status).toBe(409);
    expect(((await response.json()) as any).error.code).toBe('ACCOUNT_CHANGED');
    expect((await api('bob', '/items/' + id(90))).status).toBe(404);
  });
});
