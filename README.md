# The Optimist — Push Notification Server

## Deploy to Railway (recommended — free, never sleeps)

1. Create a GitHub repo and push this folder to it
2. Go to railway.app → New Project → Deploy from GitHub repo
3. In Railway dashboard → Variables, add all vars from .env.example
4. Railway gives you a URL like: https://optimist-push-xxx.up.railway.app
5. Copy that URL into the app: open the app → go to a debt → Set Reminder
   → the push server URL is stored automatically on first successful connection

## Supabase setup (run once)

1. Go to your Supabase project → SQL Editor → New Query
2. Paste the contents of supabase.sql → Run

## How it works

- App subscribes the browser/device to Web Push on first reminder set
- Reminder is stored in Supabase via /schedule endpoint  
- Server checks Supabase every 30 seconds for due reminders
- At the right time, server sends a Web Push message to the device
- Device's browser SW receives the push and shows the notification
- This works even when browser is fully closed (Android + Desktop Chrome)

## Local testing

```
npm install
cp .env.example .env
# fill in .env with real values
node server.js
```
