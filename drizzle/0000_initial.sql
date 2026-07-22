CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  email varchar(320) NOT NULL,
  name varchar(80) NOT NULL,
  role varchar(20) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'staff')),
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS role varchar(20) NOT NULL DEFAULT 'user';
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_role_check'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_role_check CHECK (role IN ('user', 'staff'));
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users (email);
CREATE UNIQUE INDEX IF NOT EXISTS users_name_lower_unique ON users (lower(name));

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash varchar(64) NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS sessions_token_hash_unique ON sessions (token_hash);
CREATE INDEX IF NOT EXISTS sessions_user_id_index ON sessions (user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_at_index ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  mode varchar(16) NOT NULL DEFAULT 'theme',
  series varchar(80) NOT NULL DEFAULT '水果篇',
  target_age varchar(30) NOT NULL DEFAULT '3-6岁',
  image_style varchar(50) NOT NULL DEFAULT 'children_watercolor',
  generate_count integer NOT NULL DEFAULT 1 CHECK (generate_count BETWEEN 1 AND 6),
  include_image boolean NOT NULL DEFAULT true,
  main_object varchar(100) NOT NULL DEFAULT '',
  character varchar(100) NOT NULL DEFAULT '',
  topic varchar(300) NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS workflow_runs (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status varchar(20) NOT NULL DEFAULT 'running',
  mode varchar(16) NOT NULL,
  series varchar(80),
  topic varchar(300) NOT NULL DEFAULT '',
  main_object varchar(100) NOT NULL DEFAULT '',
  character varchar(100) NOT NULL DEFAULT '',
  target_age varchar(30) NOT NULL,
  image_style varchar(50) NOT NULL,
  requested_count integer NOT NULL CHECK (requested_count BETWEEN 1 AND 6),
  include_image boolean NOT NULL,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS workflow_runs_user_created_index ON workflow_runs (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS workflow_groups (
  id uuid PRIMARY KEY,
  run_id uuid NOT NULL REFERENCES workflow_runs(id) ON DELETE CASCADE,
  group_index integer NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'running',
  script_data jsonb,
  prompt_data jsonb,
  image_url text,
  image_urls jsonb,
  caption_data jsonb,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS workflow_groups_run_group_unique ON workflow_groups (run_id, group_index);
CREATE INDEX IF NOT EXISTS workflow_groups_run_id_index ON workflow_groups (run_id);
