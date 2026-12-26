import type { Entity, Kind } from '../shared/schemas';
import { ApiError } from './errors';
type Row = {
  id: string;
  revision: number;
  payload: string;
  deleted: number;
  sequence: number;
};
export function hydrate<T>(row: Row): Entity<T> {
  return {
    id: row.id,
    revision: row.revision,
    data: JSON.parse(row.payload),
    deleted: !!row.deleted,
    sequence: row.sequence,
  };
}
export async function hash(value: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)),
    ),
    (b) => b.toString(16).padStart(2, '0'),
  ).join('');
}
export class Repository {
  constructor(
    public db: D1Database,
    public owner: string,
  ) {}
  async get<T>(kind: Kind, id: string) {
    const row = await this.db
      .prepare('SELECT * FROM entities WHERE owner_id=? AND kind=? AND id=?')
      .bind(this.owner, kind, id)
      .first<Row>();
    return row ? hydrate<T>(row) : null;
  }
  async list<T>(kind: Kind, after = '', limit = 100) {
    const { results } = await this.db
      .prepare(
        'SELECT * FROM entities WHERE owner_id=? AND kind=? AND deleted=0 AND id>? ORDER BY id LIMIT ?',
      )
      .bind(this.owner, kind, after, limit)
      .all<Row>();
    return results.map(hydrate<T>);
  }
  async all<T>(kind: Kind, max = 10000) {
    const { results } = await this.db
      .prepare(
        'SELECT * FROM entities WHERE owner_id=? AND kind=? AND deleted=0 ORDER BY id LIMIT ?',
      )
      .bind(this.owner, kind, max + 1)
      .all<Row>();
    if (results.length > max)
      throw new ApiError(
        422,
        'COLLECTION_LIMIT',
        'This operation exceeds the current collection limit.',
      );
    return results.map(hydrate<T>);
  }
  async mutate<T>(
    kind: Kind,
    id: string,
    mutationId: string,
    base: number,
    data: T,
    deleted = false,
  ) {
    const requestHash = await hash(
      JSON.stringify({ kind, id, base, data, deleted }),
    );
    const receipt = async () =>
      this.db
        .prepare(
          'SELECT request_hash,response FROM mutation_receipts WHERE owner_id=? AND mutation_id=?',
        )
        .bind(this.owner, mutationId)
        .first<{ request_hash: string; response: string }>();
    const replay = (r: { request_hash: string; response: string }) => {
      if (r.request_hash !== requestHash)
        throw new ApiError(
          409,
          'MUTATION_ID_REUSED',
          'This request ID was already used with different content.',
        );
      return JSON.parse(r.response) as Entity<T>;
    };
    const existing = await receipt();
    if (existing) return replay(existing);
    if (base > 0) {
      const current = await this.get(kind, id);
      if (!current || current.deleted)
        throw new ApiError(404, 'NOT_FOUND', 'Record not found.');
    }
    const minute = Math.floor(Date.now() / 60000);
    const allowance = await this.db
      .prepare(
        'INSERT INTO write_windows(owner_id,minute,count) VALUES(?,?,1) ON CONFLICT(owner_id,minute) DO UPDATE SET count=count+1 WHERE count<120 RETURNING count',
      )
      .bind(this.owner, minute)
      .first();
    if (!allowance)
      throw new ApiError(
        429,
        'RATE_LIMITED',
        'Too many saves. Please wait a minute and retry.',
      );
    // Keep only the active and previous windows; successful receipts bypass this limiter.
    await this.db
      .prepare('DELETE FROM write_windows WHERE owner_id=? AND minute<?')
      .bind(this.owner, minute - 1)
      .run();
    const response = { id, revision: base + 1, data, deleted };
    try {
      await this.db
        .prepare(
          'INSERT INTO mutation_receipts(owner_id,mutation_id,request_hash,kind,entity_id,base_revision,payload,deleted,response) VALUES(?,?,?,?,?,?,?,?,?)',
        )
        .bind(
          this.owner,
          mutationId,
          requestHash,
          kind,
          id,
          base,
          JSON.stringify(data),
          deleted ? 1 : 0,
          JSON.stringify(response),
        )
        .run();
    } catch (e) {
      const raced = await receipt();
      if (raced) return replay(raced);
      const message = String(e);
      for (const code of [
        'REVISION_CONFLICT',
        'ENTITY_DELETED',
        'IMPORT_IN_PROGRESS',
        'INVALID_ITEM_REFERENCE',
      ])
        if (message.includes(code))
          throw new ApiError(
            code === 'INVALID_ITEM_REFERENCE' ? 422 : 409,
            code,
            code === 'INVALID_ITEM_REFERENCE'
              ? 'One or more selected items are unavailable.'
              : 'This record changed. Reload and review your changes.',
          );
      throw e;
    }
    return replay((await receipt())!);
  }
}
