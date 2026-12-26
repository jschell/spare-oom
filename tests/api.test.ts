import { readFileSync } from 'node:fs';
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
  const sql = readFileSync('migrations/0001_foundation.sql', 'utf8').replace(
    /^--.*$/gm,
    '',
  );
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
