-- ═══════════════════════════════════════════════════════════════
-- THE OPTIMIST — Push Notifications SQL
-- Run this ONCE in your Supabase SQL Editor
-- Dashboard → SQL Editor → New Query → paste → Run
-- ═══════════════════════════════════════════════════════════════

-- Table 1: Store push subscriptions (one per device per user)
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id           BIGSERIAL PRIMARY KEY,
  user_id      UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subscription TEXT        NOT NULL,
  endpoint_hash TEXT       GENERATED ALWAYS AS (md5(subscription)) STORED,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, endpoint_hash)
);

-- Table 2: Store scheduled reminders
CREATE TABLE IF NOT EXISTS push_reminders (
  id         TEXT        PRIMARY KEY,   -- reminder id from app
  user_id    UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  fire_at    TIMESTAMPTZ NOT NULL,
  title      TEXT        NOT NULL DEFAULT '🔔 The Optimist',
  body       TEXT        NOT NULL DEFAULT '',
  tag        TEXT        NOT NULL DEFAULT '',
  fired      BOOLEAN     NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for fast scheduler queries
CREATE INDEX IF NOT EXISTS idx_push_reminders_due
  ON push_reminders(fired, fire_at)
  WHERE fired = false;

CREATE INDEX IF NOT EXISTS idx_push_subs_user
  ON push_subscriptions(user_id);

-- Row Level Security (server uses service_role key which bypasses RLS)
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_reminders     ENABLE ROW LEVEL SECURITY;

-- Allow users to read/write their own data from the app
CREATE POLICY "Users manage own subscriptions"
  ON push_subscriptions FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users manage own reminders"
  ON push_reminders FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
