PRAGMA foreign_keys = ON;
CREATE TABLE accounts (
  id TEXT PRIMARY KEY, issuer TEXT NOT NULL, subject TEXT NOT NULL,
  sequence INTEGER NOT NULL DEFAULT 0, active_import_id TEXT,
  UNIQUE(issuer, subject)
);
CREATE TABLE entities (
  owner_id TEXT NOT NULL REFERENCES accounts(id), kind TEXT NOT NULL CHECK(kind IN ('items','daily-logs','combinations','preferences','feedback')),
  id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>0), payload TEXT NOT NULL CHECK(json_valid(payload)),
  deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0,1)), sequence INTEGER NOT NULL,
  PRIMARY KEY(owner_id,kind,id)
);
CREATE INDEX entities_owner_kind ON entities(owner_id,kind,deleted,id);
CREATE TABLE mutation_receipts (
  owner_id TEXT NOT NULL REFERENCES accounts(id), mutation_id TEXT NOT NULL, request_hash TEXT NOT NULL,
  kind TEXT NOT NULL, entity_id TEXT NOT NULL, base_revision INTEGER NOT NULL,
  payload TEXT NOT NULL CHECK(json_valid(payload)), deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0,1)),
  response TEXT NOT NULL CHECK(json_valid(response)), created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(owner_id,mutation_id)
);
CREATE TABLE change_journal (
  owner_id TEXT NOT NULL REFERENCES accounts(id), sequence INTEGER NOT NULL, kind TEXT NOT NULL,
  entity_id TEXT NOT NULL, revision INTEGER NOT NULL, action TEXT NOT NULL,
  committed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(owner_id,sequence)
);
-- One receipt insert is the transaction boundary. A failed assertion rolls back
-- the receipt, sequence increment, entity and journal together on SQLite and D1.
CREATE TRIGGER apply_mutation AFTER INSERT ON mutation_receipts BEGIN
  SELECT CASE WHEN (SELECT active_import_id FROM accounts WHERE id=NEW.owner_id) IS NOT NULL THEN RAISE(ABORT,'IMPORT_IN_PROGRESS') END;
  SELECT CASE WHEN COALESCE((SELECT revision FROM entities WHERE owner_id=NEW.owner_id AND kind=NEW.kind AND id=NEW.entity_id),0) != NEW.base_revision THEN RAISE(ABORT,'REVISION_CONFLICT') END;
  SELECT CASE WHEN EXISTS(SELECT 1 FROM entities WHERE owner_id=NEW.owner_id AND kind=NEW.kind AND id=NEW.entity_id AND deleted=1) THEN RAISE(ABORT,'ENTITY_DELETED') END;
  SELECT CASE WHEN NEW.deleted=0 AND NEW.kind IN ('daily-logs','combinations','feedback') AND EXISTS(
    SELECT 1 FROM json_each(NEW.payload,'$.itemIds') ref
    WHERE NOT EXISTS(SELECT 1 FROM entities e WHERE e.owner_id=NEW.owner_id AND e.kind='items' AND e.id=ref.value AND e.deleted=0)
  ) THEN RAISE(ABORT,'INVALID_ITEM_REFERENCE') END;
  UPDATE accounts SET sequence=sequence+1 WHERE id=NEW.owner_id;
  INSERT INTO entities(owner_id,kind,id,revision,payload,deleted,sequence)
    VALUES(NEW.owner_id,NEW.kind,NEW.entity_id,NEW.base_revision+1,NEW.payload,NEW.deleted,(SELECT sequence FROM accounts WHERE id=NEW.owner_id))
    ON CONFLICT(owner_id,kind,id) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,deleted=excluded.deleted,sequence=excluded.sequence;
  INSERT INTO change_journal(owner_id,sequence,kind,entity_id,revision,action)
    VALUES(NEW.owner_id,(SELECT sequence FROM accounts WHERE id=NEW.owner_id),NEW.kind,NEW.entity_id,NEW.base_revision+1,CASE WHEN NEW.deleted=1 THEN 'delete' ELSE 'upsert' END);
  UPDATE mutation_receipts SET response=json_set(response,'$.sequence',(SELECT sequence FROM accounts WHERE id=NEW.owner_id)) WHERE owner_id=NEW.owner_id AND mutation_id=NEW.mutation_id;
END;
CREATE TABLE jobs (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES accounts(id), kind TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','running','succeeded','failed','canceled')),
  attempts INTEGER NOT NULL DEFAULT 0, lease_token TEXT, lease_until INTEGER, canceled INTEGER NOT NULL DEFAULT 0,
  error_code TEXT
);
CREATE TABLE job_dispatch_outbox (
  job_id TEXT PRIMARY KEY REFERENCES jobs(id), kind TEXT NOT NULL, next_dispatch_at INTEGER NOT NULL DEFAULT 0, published_at INTEGER
);
CREATE TRIGGER dispatch_job AFTER INSERT ON jobs BEGIN
  INSERT INTO job_dispatch_outbox(job_id,kind) VALUES(NEW.id,NEW.kind);
END;
