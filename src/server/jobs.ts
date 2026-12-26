// Foundation executor primitives. No production handler is registered yet.
export async function enqueue(
  db: D1Database,
  owner: string,
  id: string,
  kind: string,
) {
  await db
    .prepare('INSERT INTO jobs(id,owner_id,kind) VALUES(?,?,?)')
    .bind(id, owner, kind)
    .run();
}
export async function claim(
  db: D1Database,
  id: string,
  token: string,
  now: number,
) {
  return db
    .prepare(
      "UPDATE jobs SET state='running',attempts=attempts+1,lease_token=?,lease_until=? WHERE id=? AND canceled=0 AND attempts<3 AND (state='queued' OR (state='running' AND lease_until<=?)) RETURNING *",
    )
    .bind(token, now + 120000, id, now)
    .first();
}
export async function finish(
  db: D1Database,
  id: string,
  token: string,
  now: number,
) {
  return db
    .prepare(
      "UPDATE jobs SET state='succeeded',lease_token=NULL,lease_until=NULL WHERE id=? AND state='running' AND lease_token=? AND lease_until>? AND canceled=0 RETURNING id",
    )
    .bind(id, token, now)
    .first();
}
export async function pendingDispatch(db: D1Database, now: number) {
  return db
    .prepare(
      'SELECT job_id,kind FROM job_dispatch_outbox WHERE published_at IS NULL AND next_dispatch_at<=? LIMIT 100',
    )
    .bind(now)
    .all();
}
