// Applied in order at boot. Never edit a migration that has been deployed: add a new one.
export const MIGRATIONS = [
  {
    id: 1,
    name: 'accounts and progress',
    sql: `
      CREATE TABLE users (
        id           uuid PRIMARY KEY,
        name         text NOT NULL,
        name_key     text UNIQUE,              -- lower-case name; NULL for guests
        is_guest     boolean NOT NULL,
        pass_hash    text,
        created_at   timestamptz NOT NULL DEFAULT now(),
        last_seen_at timestamptz NOT NULL DEFAULT now(),
        wins         integer NOT NULL DEFAULT 0,
        matches      integer NOT NULL DEFAULT 0,
        kills        integer NOT NULL DEFAULT 0,
        best_place   integer NOT NULL DEFAULT 0, -- battle royale only; 0 = none finished yet
        xp           bigint  NOT NULL DEFAULT 0,
        lifetime     jsonb   NOT NULL DEFAULT '{}', -- totals that achievements are computed from
        CHECK (is_guest OR (name_key IS NOT NULL AND pass_hash IS NOT NULL))
      );
      CREATE INDEX users_by_wins  ON users (wins  DESC, kills DESC, id) WHERE NOT is_guest AND matches > 0;
      CREATE INDEX users_by_kills ON users (kills DESC, wins  DESC, id) WHERE NOT is_guest AND matches > 0;
      CREATE INDEX users_by_xp    ON users (xp    DESC, wins  DESC, id) WHERE NOT is_guest AND matches > 0;

      CREATE TABLE sessions (
        token_hash text PRIMARY KEY,           -- SHA-256 of the token; the token itself is never stored
        user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz NOT NULL
      );
      CREATE INDEX sessions_by_user   ON sessions (user_id, created_at DESC);
      CREATE INDEX sessions_by_expiry ON sessions (expires_at);

      CREATE TABLE user_characters (
        user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        char_id    text NOT NULL,
        wins       integer NOT NULL DEFAULT 0,
        matches    integer NOT NULL DEFAULT 0,
        kills      integer NOT NULL DEFAULT 0,
        best_place integer NOT NULL DEFAULT 0,
        xp         bigint  NOT NULL DEFAULT 0,
        PRIMARY KEY (user_id, char_id)
      );

      CREATE TABLE user_achievements (
        user_id        uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        achievement_id text NOT NULL,
        unlocked_at    timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, achievement_id)
      );

      -- One row per finished match and human. The primary key is what makes a result count once.
      CREATE TABLE match_results (
        match_id   text NOT NULL,
        user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        mode       text NOT NULL,
        char_id    text NOT NULL,
        place      integer NOT NULL,
        total      integer NOT NULL,
        won        boolean NOT NULL,
        kills      integer NOT NULL,
        damage     integer NOT NULL,
        level      integer NOT NULL,
        seconds    integer NOT NULL,
        xp         integer NOT NULL,
        outcome    jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (match_id, user_id)
      );
      CREATE INDEX match_results_by_user ON match_results (user_id, created_at DESC);
      CREATE INDEX match_results_by_date ON match_results (created_at);
    `,
  },
];
