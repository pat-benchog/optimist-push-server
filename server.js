// ═══════════════════════════════════════════════════════════════
// THE OPTIMIST — Push Notification Server
// Node.js + Express + web-push + Supabase
// Stores reminders, checks every 30s, fires Web Push on time.
// ═══════════════════════════════════════════════════════════════
'use strict';

const express  = require('express');
const cors     = require('cors');
const webpush  = require('web-push');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '1mb' }));

const {
  VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_EMAIL,
  SUPABASE_URL, SUPABASE_SERVICE_KEY, PORT = 3000
} = process.env;

['VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY','SUPABASE_URL','SUPABASE_SERVICE_KEY'].forEach(k => {
  if (!process.env[k]) { console.error('Missing env var:', k); process.exit(1); }
});

webpush.setVapidDetails(
  VAPID_EMAIL || 'mailto:admin@theoptimist.app',
  VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY
);

const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

// ── Routes ──────────────────────────────────────────────────────
app.get('/', (_, res) => res.json({ ok: true, service: 'The Optimist Push Server' }));

app.get('/config', (_, res) => res.json({ vapidPublicKey: VAPID_PUBLIC_KEY }));

app.post('/subscribe', async (req, res) => {
  const { userId, subscription } = req.body;
  if (!userId || !subscription?.endpoint)
    return res.status(400).json({ error: 'userId and subscription required' });
  const hash = Buffer.from(subscription.endpoint).toString('base64').slice(0, 64);
  const { error } = await sb.from('push_subscriptions').upsert({
    user_id: userId, subscription: JSON.stringify(subscription),
    endpoint_hash: hash, updated_at: new Date().toISOString()
  }, { onConflict: 'user_id,endpoint_hash' });
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

app.post('/schedule', async (req, res) => {
  const { userId, reminder } = req.body;
  if (!userId || !reminder?.id || !reminder?.fireAt)
    return res.status(400).json({ error: 'userId, reminder.id, reminder.fireAt required' });
  const { error } = await sb.from('push_reminders').upsert({
    id: reminder.id, user_id: userId,
    fire_at: new Date(reminder.fireAt).toISOString(),
    title: reminder.title || 'The Optimist',
    body: reminder.body || '', tag: reminder.tag || reminder.id,
    fired: false, created_at: new Date().toISOString()
  }, { onConflict: 'id' });
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

app.post('/cancel', async (req, res) => {
  const { remId } = req.body;
  if (!remId) return res.status(400).json({ error: 'remId required' });
  await sb.from('push_reminders').delete().eq('id', remId);
  res.json({ ok: true });
});

// ── Scheduler ───────────────────────────────────────────────────
async function runScheduler() {
  try {
    const { data: due, error } = await sb.from('push_reminders')
      .select('*').eq('fired', false).lte('fire_at', new Date().toISOString());
    if (error || !due?.length) return;
    console.log(`[scheduler] ${due.length} due`);
    for (const rem of due) await fireReminder(rem);
  } catch (e) { console.error('[scheduler]', e.message); }
}

async function fireReminder(rem) {
  try {
    await sb.from('push_reminders').update({ fired: true }).eq('id', rem.id);
    const { data: subs } = await sb.from('push_subscriptions')
      .select('subscription').eq('user_id', rem.user_id);
    if (!subs?.length) return;
    const payload = JSON.stringify({ title: rem.title, body: rem.body, tag: rem.tag, remId: rem.id, url: '/' });
    const results = await Promise.allSettled(
      subs.map(s => {
        const sub = typeof s.subscription === 'string' ? JSON.parse(s.subscription) : s.subscription;
        return webpush.sendNotification(sub, payload, { TTL: 86400, urgency: 'high' });
      })
    );
    let sent = 0;
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') { sent++; }
      else if (r.reason?.statusCode === 410 || r.reason?.statusCode === 404) {
        const sub = typeof subs[i].subscription === 'string' ? JSON.parse(subs[i].subscription) : subs[i].subscription;
        const hash = Buffer.from(sub.endpoint).toString('base64').slice(0, 64);
        sb.from('push_subscriptions').delete().eq('user_id', rem.user_id).eq('endpoint_hash', hash).then(() => {});
      }
    });
    console.log(`[push] ${rem.id} — ${sent}/${subs.length} sent`);
  } catch (e) { console.error('[fireReminder]', e.message); }
}

setInterval(runScheduler, 30_000);
setTimeout(runScheduler, 3_000);

app.listen(PORT, () => console.log(`The Optimist Push Server on port ${PORT}`));
