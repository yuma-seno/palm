-- A player's account. A passkey is the only way in, so there is no password and
-- no email here; `display_name` is what the table shows and `id` is what a token
-- carries and a room trusts.
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- One passkey. A player may register one per device, so the credential is the
-- primary key and the user it belongs to is a plain reference.
CREATE TABLE passkey_credentials (
  credential_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  public_key BLOB NOT NULL,
  counter INTEGER NOT NULL,
  transports TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX passkey_credentials_user_id ON passkey_credentials (user_id);
