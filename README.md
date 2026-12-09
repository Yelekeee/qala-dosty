# Qala Dosty — AI-powered Urban Accessibility Platform for Almaty

> «Қала досты» · Город для каждого · Almaty, Kazakhstan

## What it does

Qala Dosty is a cross-platform (Expo web + iOS/Android) app that makes Almaty's
urban environment accessible for people with disabilities. Users discover accessible
places on a map, contribute new spots, analyse any location via AI camera scan, build
wheelchair-friendly routes, and chat with an AI assistant — all in Kazakh or Russian.

## Architecture

```
┌────────────────────────────────────────────────────────────┐
│                    Expo / React Native App                 │
│  Home │ Map │ Scanner │ Qala AI │ Profile                 │
│  Route │ Reports │ Pricing │ Moderation │ Payments        │
└────────────────┬───────────────────────────────────────────┘
                 │  supabase-js (REST + Realtime + Auth)
┌────────────────┴───────────────────────────────────────────┐
│                       Supabase                             │
│  Auth  │  PostgreSQL DB  │  Storage (photos/receipts)      │
│                                                            │
│  Edge Functions (Deno):                                    │
│  ai-scan · ai-chat · ai-route · ai-report · ai-moderate   │
│       ↓ OpenAI gpt-4o-mini (via OPENAI_API_KEY secret)    │
└────────────────────────────────────────────────────────────┘
```

## AI Features (≥30 % of product)

| # | Feature | Edge Function | Model |
|---|---------|--------------|-------|
| 1 | **AI Scanner** – photo → score + detected objects + recs | `ai-scan` | gpt-4o-mini vision |
| 2 | **Accessibility Index** – final score = 60% AI + 40% reviews | SQL view | — |
| 3 | **Qala AI Chat** – context-aware assistant with place retrieval | `ai-chat` | gpt-4o-mini |
| 4 | **Smart Route** – wheelchair path + obstacle warnings + AI summary | `ai-route` | gpt-4o-mini + ORS |
| 5 | **AI Reports** (B2B) – district-level markdown report | `ai-report` | gpt-4o-mini |
| 6 | **AI Moderation Helper** – duplicate check + recommendation | `ai-moderate` | gpt-4o-mini |

## Running Locally

```bash
# 1. Clone and install
git clone https://github.com/your-org/qala-dosty
cd qala-dosty
npm install

# 2. Environment
cp .env.example .env
# Fill in EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY

# 3. Database
npx supabase db push          # runs all migrations
# (or) npx supabase db reset  # wipe + re-seed

# 4. Edge function secrets (one-time setup)
npx supabase secrets set OPENAI_API_KEY=sk-...
npx supabase secrets set ORS_API_KEY=...        # https://openrouteservice.org (free)

# 5. Deploy edge functions
npx supabase functions deploy ai-scan
npx supabase functions deploy ai-chat
npx supabase functions deploy ai-route
npx supabase functions deploy ai-report
npx supabase functions deploy ai-moderate

# 6. Start the app
npm run web      # web dev server
npm start        # Expo Go (scan QR)
```

## Deploy to expo.app (web)

```bash
npx expo export -p web
npx eas deploy --platform web
```

## Test Accounts

Create these in **Supabase Dashboard → Authentication → Users → Add user**,
then set roles in **SQL Editor**:

```sql
UPDATE profiles SET role = 'moderator'
  WHERE id = (SELECT id FROM auth.users WHERE email = 'moderator@qaladosty.kz');
UPDATE profiles SET role = 'admin'
  WHERE id = (SELECT id FROM auth.users WHERE email = 'admin@qaladosty.kz');
UPDATE profiles SET role = 'business'
  WHERE id = (SELECT id FROM auth.users WHERE email = 'business@qaladosty.kz');

-- Give business user an active subscription:
INSERT INTO subscriptions (user_id, plan_id, status, active_until)
SELECT
  (SELECT id FROM auth.users WHERE email = 'business@qaladosty.kz'),
  (SELECT id FROM plans WHERE code = 'business'),
  'active',
  now() + interval '30 days';
```

| Email | Password | Role |
|-------|----------|------|
| user@qaladosty.kz | QalaUser2024! | user |
| moderator@qaladosty.kz | QalaMod2024! | moderator |
| business@qaladosty.kz | QalaBiz2024! | business (active sub) |

## Kaspi Payment Setup

1. **Option A — Kaspi Pay link:** Kaspi Pay app → Удалённая оплата → Ссылка для оплаты → copy URL → set `EXPO_PUBLIC_KASPI_PAY_URL` in `.env`.
2. **Option B — Kaspi Gold transfer:** Set `EXPO_PUBLIC_KASPI_PHONE=+77001234567` in `.env`.
3. If both are empty → DEMO mode (shows fake Kaspi screen for defence).

## AI Scanner Accuracy Evaluation

```bash
# Place test images in eval/images/, update eval/labels.json, then:
npx ts-node scripts/eval-scanner.ts
```

## 6-Minute Demo Script

1. **Scanner (1 min):** Scanner tab → pick photo of a street → AI analyses → score ring + objects + recommendations.
2. **Add to Map (30 s):** Tap "Картаға қосу" → map opens pre-filled → submit.
3. **Moderation (45 s):** Login `moderator@qaladosty.kz` → Profile → Moderation → "AI ұсынысын алу" → hint → Approve.
4. **Route (45 s):** Profile → Route → type A and B in Almaty → AI finds wheelchair path → warnings + AI summary.
5. **Qala AI Chat (45 s):** Qala AI tab → "Жақын жердегі қолжетімді кафе" → AI replies with real DB places.
6. **Business Report (1 min):** Login `business@qaladosty.kz` → Profile → AI Reports → "Алмалы" → Generate → markdown report.
7. **Kaspi Payment Demo (45 s):** Profile → Subscriptions → Business → DEMO banner → enter phone → "Я оплатил" → pending.
8. **Admin Confirms (30 s):** Admin → Profile → Payments → Confirm → subscription activates.

## Checklist before demo

- [ ] `supabase db push` — applies migration + seeds 28 Almaty places
- [ ] Create 3 test accounts in Supabase Auth dashboard
- [ ] `supabase secrets set OPENAI_API_KEY=sk-...`
- [ ] Deploy 5 edge functions
- [ ] (Optional) Set `EXPO_PUBLIC_KASPI_PAY_URL` or `EXPO_PUBLIC_KASPI_PHONE`
- [ ] `eas deploy` to publish web version

**Security note:** The OpenAI API key is stored ONLY as a Supabase secret, never
in client code. If a key was previously committed, rotate it at platform.openai.com.
