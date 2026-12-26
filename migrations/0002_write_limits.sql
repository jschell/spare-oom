CREATE TABLE write_windows (
  owner_id TEXT NOT NULL REFERENCES accounts(id), minute INTEGER NOT NULL, count INTEGER NOT NULL,
  PRIMARY KEY(owner_id,minute)
);
