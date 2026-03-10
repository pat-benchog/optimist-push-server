-- ═══════════════════════════════════════════════════════════════
-- THE OPTIMIST — Push Server Tables
-- Run ONCE in Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════════

-- Push subscriptions (one row per device per user)
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id            BIGSERIAL   PRIMARY KEY,
  user_id       UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subscription  TEXT        NOT NULL,
  endpoint_hash TEXT        NOT NULL,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, endpoint_hash)
);

-- Scheduled reminders
CREATE TABLE IF NOT EXISTS push_reminders (
  id         TEXT        PRIMARY KEY,
  user_id    UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  fire_at    TIMESTAMPTZ NOT NULL,
  title      TEXT        NOT NULL DEFAULT 'The Optimist',
  body       TEXT        NOT NULL DEFAULT '',
  tag        TEXT        NOT NULL DEFAULT '',
  fired      BOOLEAN     NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reminders_due
  ON push_reminders(fired, fire_at) WHERE fired = false;

CREATE INDEX IF NOT EXISTS idx_subs_user
  ON push_subscriptions(user_id);

-- RLS: server uses service_role key (bypasses RLS), so these just protect direct access
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_reminders     ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own subs"     ON push_subscriptions FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "own reminders" ON push_reminders    FOR ALL USING (auth.uid() = user_id);
