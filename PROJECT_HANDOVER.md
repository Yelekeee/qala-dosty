# Qala Dosty — Handover & Defense Notes

> What was added to the project after it was handed over, how each part works,
> which files to open, and how to answer the teacher's questions.
>
> Live app: **https://qala-dosty.vercel.app**
> Work period covered: **6–8 December 2026**

---

## 0. Read this first (5-minute summary)

- **Qala Dosty** is an AI-powered accessibility map of Almaty for people with disabilities. It runs on web and on phones and is built with **Expo (React Native)**, **Supabase** and **Claude AI**. The UI is in Kazakh and Russian.
- **You started it** with Home, Map, Add place, Moderation, Account and an AI chat tab. The chat called a Gemini function named `qala-ai`. There were 4 tabs and no database migration in the repo.
- **We continued it** using Claude Code, an AI coding assistant. We added:
  - the full database (migration file)
  - 5 AI backend functions: Scanner, Chat, Route, Reports, Moderation helper
  - 7 new screens: Scanner, Profile, Register, Route, Reports, Pricing, Payments
  - a payment flow and role-based access (user / moderator / business / admin)
  - a new design and a layout that adapts to desktop and phone
  - deployment to Vercel
  - fixes for about 25 bugs
- **Two important changes to your setup:**
  1. **New Supabase project.** Your old project (`tgnxuouwfoseloeqfxde`) could not be accessed from our account, so we created a new one: `ccbcdvphdltqfcafrxyt`, region Tokyo. Data from your old project was **not** copied. The new database starts from the migration plus 28 seeded Almaty places.
  2. **The AI provider is Anthropic Claude (`claude-haiku-4-5`), not OpenAI or Gemini.** We had an Anthropic key, so we used it. The helper file is still called `openai.ts`, and its functions keep the names `callOpenAI` and `callOpenAIJson` so the other code didn't need changes.

---

## 1. Timeline: who did what

| Date | Who | What |
|---|---|---|
| 23 Nov | Original author | Project created from the `create-expo-app` template (`explore.tsx`, themed components, hooks) |
| ~3 Dec | Original author | Supabase client (`src/Lib/supabase.ts`), KK/RU language context (`src/context/LanguageContext.tsx`), Home, Map (native + web/Leaflet), Add place, Moderation, Auth, Qala AI chat (Gemini `qala-ai` function, not in repo). 4 tabs. Published on `qala-dosty.expo.app` |
| 6 Dec (session 1) | Us | Read the whole codebase and wrote the list of problems. Built the DB migration, 5 AI Edge Functions, the Scanner, Profile, Route, Reports, Pricing and Payments screens, the `useAuth` and `useSubscription` hooks, the knowledge base, the eval script, the README and `.env.example`. Fixed the migration order bug (`is_role()` was defined before `profiles` existed) |
| 6 Dec (session 2) | Us | Created the new Supabase project, pushed the migration, switched the AI to Anthropic Claude, deployed the functions, added the **Register page** |
| 7 Dec (morning) | Us | First redesign (dark). Fixed the Pricing page for guests. Fixed the Route button, map layout, hydration warning, navigation that did nothing, and white/black flicker |
| 7 Dec (day) | Us | **Final design** (cream/green/lime, Ionicons instead of emoji, city-skyline hero card). Redesigned the map and its filters. Inline Add-place and Report panels. Fixed Pricing navigation |
| 7–8 Dec (night) | Us | **Vercel deploy**. Updated the retired AI model. Adaptive layout (sidebar + mobile bar). Login screen first when you open the site. Registration DB fix. Email confirmation turned off. Test accounts for each role. Moderation fixes. New 2-step payment form. PDF export of payments. Working mobile tab bar |

You can tell the files apart by their modification date: files dated **23 Nov to 3 Dec** are yours, and files dated **6 to 8 Dec** were added or changed by us.

---

## 2. Tech stack and architecture

```
┌───────────────────────────────────────────────────────────────┐
│            Expo / React Native app (web + iOS + Android)       │
│  Tabs:   Басты │ Карта │ Сканер │ Qala AI │ Профиль             │
│  Hidden: auth, register, route, reports, pricing, payments,    │
│          moderation  (opened from buttons / Profile menu)      │
└───────────────┬───────────────────────────────────────────────┘
                │ supabase-js (Auth, Database REST, Functions)
┌───────────────┴───────────────────────────────────────────────┐
│                         Supabase                               │
│  Auth (email+password)  │  PostgreSQL + RLS  │  Storage        │
│  Edge Functions (Deno):                                        │
│    ai-scan · ai-chat · ai-route · ai-report · ai-moderate      │
│        │                         │                             │
│        ▼                         ▼                             │
│  Anthropic Claude          OpenRouteService                    │
│  (claude-haiku-4-5)        (wheelchair routing)                │
└───────────────────────────────────────────────────────────────┘
Hosting of the web build: Vercel  (static SPA from `expo export`)
```

| Layer | Technology | Where |
|---|---|---|
| Frontend | Expo SDK 58, React Native 0.88, React 19, expo-router (file-based routing), react-native-web | `src/app/*` |
| Map (web) | Leaflet 1.9.4 loaded from CDN | `src/app/map.web.tsx` |
| Map (phone) | `react-native-maps` | `src/app/map.tsx` |
| Icons | `@expo/vector-icons` (Ionicons) | all screens |
| Backend | Supabase: Postgres, Auth, Storage, Edge Functions (Deno) | `supabase/` |
| AI | Anthropic Claude `claude-haiku-4-5` (text + vision) | `supabase/functions/_shared/openai.ts` |
| Routing API | OpenRouteService (`wheelchair`, fallback `foot-walking`) | `supabase/functions/ai-route` |
| Hosting | Vercel | `vercel.json` |

**Key security rule:** the AI key is **never** in the app. It is stored as a Supabase secret (`ANTHROPIC_API_KEY`) and only the Edge Functions use it. The app only has the Supabase URL and the *anon* key. These are public by design and protected by RLS.

---

## 3. What existed before vs. what we added

### Existed (your work)
- Home screen, Map with Add place and Report problem, Moderation screen, Auth screen, Qala AI chat
- KK/RU language switch (`LanguageContext`)
- Supabase client with localStorage on web and AsyncStorage on phone
- DB using the columns `verification_status` ('verified'…) and `latitude`/`longitude`, plus a `place_reports` table
- 4 tabs: Главная, Карта, Модерация, Аккаунт

### Problems found at the start
- No `supabase/` folder: no migrations and no function code in the repo
- Only 4 tabs; no Scanner, Profile, Route, Reports or Pricing screens
- AI chat used Gemini through `qala-ai`, and the code for that function wasn't in the repo
- Empty map (no seed data)
- No roles or payments

### Added by us (file list)

**Backend**
- `supabase/migrations/20241206000000_qala_dosty.sql`: the whole schema, RLS, storage buckets, seed data
- `supabase/functions/_shared/openai.ts`: shared AI helper (Anthropic) with timeout and retry
- `supabase/functions/_shared/cors.ts`: CORS headers
- `supabase/functions/ai-scan/`, `ai-chat/`, `ai-route/`, `ai-report/`, `ai-moderate/`
- `supabase/config.jsonc`: Supabase project config (email confirmation turned off)

**Frontend: new screens**
- `src/app/scanner.tsx`, `profile.tsx`, `register.tsx`, `route.tsx`, `reports.tsx`, `pricing.tsx`, `payments.tsx`

**Frontend: rewritten or changed**
- `src/app/index.tsx` (Home, fully redesigned)
- `map.tsx` and `map.web.tsx` (new DB columns, design, filters, inline add/report panels, scanner deep link)
- `assistant.tsx` (switched to `ai-chat` / `ai-scan`, error handling)
- `moderation.tsx` (new columns, AI hint card, buttons that work on web)
- `auth.tsx`
- `_layout.tsx` (sends you to the login screen if you're not logged in)
- `src/components/app-tabs.tsx` and `app-tabs.web.tsx` (5 tabs, adaptive sidebar/bottom bar)
- `src/constants/theme.ts`, `src/components/animated-icon.tsx` (colors)
- `app.json` (light theme, web SPA output)

**Hooks**
- `src/hooks/useAuth.ts`: current user and role
- `src/hooks/useSubscription.ts`: whether the user has an active paid plan

**Other**
- `knowledge/qala_dosty_kb.md`: knowledge base for the AI assistant
- `eval/labels.json`, `scripts/eval-scanner.ts`: script that measures scanner accuracy
- `README.md`, `.env.example`, `vercel.json`, `.gitignore`

---

## 4. Features: what they do and how they are built

### 4.1 Authentication, registration and the login gate
**What:** When you open the site you see the login screen first. After you log in you go to Home. Registration gives clear success and error messages.

**How:**
- `src/app/auth.tsx` calls `supabase.auth.signInWithPassword()`. On success it calls `router.navigate('/')`. Errors appear in a red banner on the page. We first used `Alert.alert`, but that doesn't work properly in the browser.
- `src/app/register.tsx` has fields for full name, email, password and repeat password. The password-match check runs as you type. It calls `supabase.auth.signUp()` and shows a green banner or goes straight to Home.
- `src/app/_layout.tsx` checks `supabase.auth.getSession()` when the app starts. If there is no session it calls `router.replace('/auth')`. It also listens to `onAuthStateChange`, so after **sign out** you go back to `/auth`.
- In the database, the trigger `handle_new_user()` creates a `profiles` row automatically for every new user, with role `user`.
- **Email confirmation is turned off** (`enable_confirmations: false`). The free Supabase plan only sends 3 emails per hour, so users are confirmed immediately.

### 4.2 Roles (user / moderator / business / admin)
- The role is stored in `profiles.role`.
- `src/hooks/useAuth.ts` loads the user and their role.
- `profile.tsx` shows different menu items for each role:
  - **User:** Маршрут, Жазылымдар (subscriptions)
  - **Business:** + AI Есептер (AI reports)
  - **Moderator:** + Модерация
  - **Admin:** + Модерация + Төлемдер (payments)
- On the backend the SQL helper `is_role(ARRAY['admin',...])` is used inside RLS policies.

### 4.3 Map: view, filter, add a place, report a problem
**What:** An interactive map of Almaty. Markers are coloured by accessibility. You can filter by accessibility (all / accessible / not accessible) and by category (ramp, lift, toilet, entrance…). You can add a new place or report a problem.

**How:**
- On the web it uses **Leaflet**, loaded from a CDN (`map.web.tsx`). On phones it uses **react-native-maps** (`map.tsx`). Expo picks the right file automatically by its `.web.tsx` suffix.
- It shows `places` where `status = 'approved'`.
- **Add place:** press "Добавить место" → pick a status and category in the panel → tap the map → fill in the form → the place is inserted with `status = 'pending'` and waits for a moderator.
- **Report a problem:** pick a category → tap the map → describe the problem → a row is inserted into `place_reports`.
- **Deep link from the Scanner:** `/map?scan_score=72&scan_status=partial` fills the Add-place form with the AI result.

### 4.4 AI Scanner (AI feature #1)
**What:** You take a photo or choose one from the gallery. The AI returns an accessibility score from 0 to 100, a status, the objects it found (ramp, stairs, tactile paving…) with their condition and confidence, the problems, and 3 recommendations.

**How:**
1. `scanner.tsx` uses `expo-image-picker` to get the image as base64.
2. It calls `supabase.functions.invoke('ai-scan', { base64, mime_type, language })`.
3. `supabase/functions/ai-scan/index.ts` sends the image to **Claude vision** with a fixed expert system prompt. The response must be **JSON only**. JSON mode works by "prefilling" the assistant's reply with `{`; if the JSON is invalid, it retries once.
4. Score rules: **≥70 accessible, 40–69 partial, <40 inaccessible**. If the photo isn't of a street or building, the AI returns `{valid:false, reason}`.
5. The result is saved in the `ai_scans` table along with the model name and latency.
6. The UI shows the score and the lists. The "Дұрыс / Қате" (correct / wrong) buttons write `ai_scans.is_correct`, which is user feedback used to judge accuracy. "Картаға қосу" (add to map) opens the map's Add-place form already filled in.

### 4.5 Qala AI assistant (AI feature #2)
**What:** A chat that answers questions about accessibility, the app and places, in KK or RU. You can also attach a photo, and it will be analysed like in the Scanner.

**How:**
- `assistant.tsx`:
  - If the question asks to *find a place*, it first searches approved places in the database directly. This means it never invents places.
  - Otherwise it calls `ai-chat`.
  - If a photo is attached, it calls `ai-scan` and turns the result into a chat message.
- `ai-chat/index.ts` is a simple **RAG-style** setup (Retrieval-Augmented Generation: the AI gets real data together with the question). The system prompt includes:
  1. The role and rules: answer in the user's language, keep it short, never invent places.
  2. The **knowledge base**, written into the code (a copy of `knowledge/qala_dosty_kb.md`).
  3. The **top 8 approved places** from the database.
  4. The **last 10 messages** of the conversation.
- The messages are saved to `chat_messages`.

### 4.6 Smart accessible route (AI feature #3)
**What:** You choose point A (or "my location") and point B. You get a wheelchair-friendly route with the distance, time, steps, warnings about inaccessible places, and a short friendly explanation written by the AI.

**How:**
- `route.tsx` gets your location with `expo-location` and calls `ai-route`.
- `ai-route/index.ts`:
  1. Calls **OpenRouteService** with the `wheelchair` profile. If that fails, it falls back to `foot-walking`. This needs the `ORS_API_KEY` secret.
  2. Looks in the database for approved places that are *not* accessible inside the route's bounding box (plus about 100 m), and adds them as **warnings**.
  3. Asks Claude to write up to 3 friendly sentences about the route.
  4. Saves everything to `routes`.

### 4.7 AI Reports for businesses (AI feature #4)
**What:** Business and admin users, or anyone with a paid plan, can generate an accessibility report for a district in Markdown.

**How:**
- `reports.tsx` checks the role and subscription. If you don't have access, it shows a paywall that leads to Pricing.
- `ai-report/index.ts`:
  1. Checks the JWT, role and subscription on the server and returns 403 if access isn't allowed.
  2. Collects statistics: number of places, share of accessible / partial / inaccessible, average score, and the most common problems from `ai_scans`.
  3. Claude writes a report with these sections: key findings, a table, problems, a list of places to fix first, recommendations, and a note that the report was AI-generated and must be checked by an expert.
  4. Saves the report to `reports`.

### 4.8 AI moderation helper (AI feature #5)
**What:** When a moderator opens a pending place, they see a hint card: **approve / reject / check**, with reasons and possible duplicates. The moderator still makes the final decision.

**How:**
- `moderation.tsx` calls `ai-moderate` with the `place_id`.
- The function finds places within about 30 m (±0.0003°), possible duplicates. It then asks Claude to check for duplicates, whether the category matches, and spam or offensive text. The answer is JSON.
- The moderator presses **Подтвердить** (approve) or **Отклонить** (reject), and `places.status` is updated. Reports in `place_reports` are handled the same way.

### 4.9 Accessibility Index (AI feature #6, database side)
- The SQL view `place_scores` in the migration computes **final score = 0.6 × AI score + 0.4 × user rating**. User ratings come from `reviews`, scaled from 1–5 stars to 0–100.
- ⚠️ The view exists in the database, but **the screens don't use it yet**. They read `places.accessibility_score` directly. See section 8.

> **"At least 30% of features are AI":** Scanner, Assistant, Route, Reports, Moderation helper and the Index are AI features, out of about 12 user-facing features (Map, Add place, Report, Auth, Profile, Pricing/Payment, Admin payments, Moderation, and so on). That is about 50%.

### 4.10 Subscriptions and payment (Pricing)
**What:** Plan cards, then a 2-step payment form, then a receipt.

**How (`src/app/pricing.tsx`):**
1. **Choose:** plans come from the `plans` table: Free 0 ₸, Audit 25 000 ₸ (one time), Business 30 000 ₸/month, City Pro 150 000 ₸/month. If the table can't be loaded, fallback plans are shown. Guests are asked to log in first.
2. **Step 1/2, personal info:** first name, last name, patronymic, city and phone are all required, and the phone needs at least 10 digits.
3. **Step 2/2, card:** a live card preview with formatting for the card number, expiry, CVC and name.
4. **Done:** a row is inserted into `payments` with `status = 'pending'`, `payer_name` and `payer_phone`, and a receipt screen is shown.

⚠️ **This is a demo or simulated payment. No money is charged.** The card number, expiry and CVC are only checked in the form. They are **never sent or stored**; only the name, phone, plan and amount go to the database. A real version would use Kaspi Pay or a payment provider and would not collect card data itself.

### 4.11 Admin: confirming payments and PDF export
**What:** An admin sees all payments and can confirm or reject them, and export a PDF.

**How (`src/app/payments.tsx`):**
- **Растау (Confirm)** sets `payments.status = 'paid'` and records `confirmed_at` and `confirmed_by`. It then creates a `subscriptions` row: 30 days for monthly plans, 365 days for others.
- **Қабылдамау (Reject)** sets `status = 'rejected'`.
- **↓ PDF** builds an HTML report (totals plus a table of all payments), opens it in a new tab and opens the browser's print dialog, where you choose "Save as PDF". There is no extra library.
- On the web, confirmations use `window.confirm()` because `Alert.alert` with buttons doesn't work in browsers.

### 4.12 Design and adaptive navigation
- **Design system:**
  - Background: cream `#F7F8F3`
  - Primary: forest green `#1B4332`
  - Accent: lime `#C5F135`
  - Cards: white, with pill-shaped buttons and Ionicons
  - Defined in `src/constants/theme.ts` and the screens' style constants
- **Home:**
  - Logo ("Q")
  - Green hero card with a drawn city skyline and mountains
  - Stats, status pills, feature cards and a mission card
- **Desktop (width ≥ 768 px):**
  - Sidebar on the left (230 px), with the active page highlighted
  - Hidden on the login and register screens
- **Phone (width < 768 px):**
  - Custom bottom bar with 5 equal tabs, icons and labels
  - Safe-area padding for the iPhone home indicator and larger tap areas
  - Hidden on the login and register screens
- **File:** `src/components/app-tabs.web.tsx`. Hidden screens are registered with `tabBarButton: () => null`, so they still work as routes but don't appear in the bar.
- **Languages:** Kazakh by default, with a KK/RU switch in Profile. The choice is saved in AsyncStorage/localStorage and in `profiles.language`.

### 4.13 Deployment
- **Web:** Vercel. `vercel.json` runs `npx expo export --platform web`, which puts the output in `dist/`. Every URL is rewritten to `/index.html` (single-page app), so `/map` and `/pricing` work when you reload the page.
  - To deploy: `npx expo export --platform web && npx vercel --prod --yes`
- **Backend:** Supabase.
  - Database: `npx supabase db push`
  - Functions: `npx supabase functions deploy`
  - Secrets: `npx supabase secrets set ...`

---

## 5. Database (Supabase / PostgreSQL)

The migration file `supabase/migrations/20241206000000_qala_dosty.sql` is **safe to re-run** because it uses `IF NOT EXISTS` and `DROP POLICY IF EXISTS`.

| Table | Purpose |
|---|---|
| `profiles` | One row per user: name, **role**, organization, language. Created automatically by a trigger |
| `places` | Places on the map: name, address, category, `latitude`/`longitude`, `status` (pending/approved/rejected), `accessibility_score`, `accessibility_status`, `features`, `ai_summary` |
| `place_photos` | Photos of places |
| `place_reports` | Problems reported by users (from the map) |
| `ai_scans` | Every AI scan: result JSON, score, model, latency, `is_correct` feedback |
| `reviews` | User ratings from 1 to 5, used in the Accessibility Index |
| `routes` | Routes that were built, with their warnings and AI explanation |
| `reports` | AI reports that were generated (Markdown) |
| `chat_messages` | Chat history |
| `plans` | Subscription plans (seeded) |
| `payments` | Payments (pending/paid/rejected) |
| `subscriptions` | Active plans with `active_until` |
| view `place_scores` | Accessibility Index: 60% AI + 40% reviews |

**Data migration from your schema:** a new `status` column was added, and the old `verification_status` values were copied into it: `verified` became `approved`, `rejected` stayed `rejected`, everything else became `pending`. All screens now use `status`.

**RLS (Row Level Security), in short:**
- Anyone can read approved places.
- Logged-in users can add places (always as pending), scans, reviews, chat messages, routes and payments, and can see their own rows.
- Moderators and admins can read and update all places and reports.
- Admins manage payments and subscriptions.

**Storage:** the `photos` bucket is public to read. The `receipts` bucket is private: only the owner and admins can read it.

**Seed data:** 28 real Almaty places with real coordinates, such as MEGA, Esentai, KIMEP, KazGASA, MOK, hospitals and metro stations, with mixed accessibility.

---

## 6. Bugs we fixed (problem → cause → fix)

Good material if the teacher asks "what difficulties did you have?"

| # | Problem | Cause | Fix |
|---|---|---|---|
| 1 | Migration failed | `is_role()` read `profiles` before that table was created | Moved the function below the table |
| 2 | Couldn't link the old Supabase project | Our account didn't have access to the original project | Created a new project on our account and pushed the migration |
| 3 | AI chat: "couldn't connect" | The model `claude-3-5-haiku-20241022` was **retired** by Anthropic | Switched to `claude-haiku-4-5` (one constant) and redeployed all functions |
| 4 | Login and Pricing buttons did nothing | `href: null` in the new expo-router removes the route completely | Used `tabBarButton: () => null` instead |
| 5 | "Plans" button opened Home | `<Link asChild>` around a `Pressable` failed silently on the web | Used `router.navigate()` in `onPress` |
| 6 | White/black flicker | Mixed dark and light themes: tab bar, splash and `app.json` | One light palette everywhere |
| 7 | Blank white page | A theme object was built when the module loaded, before its import was ready | Went back to a theme built at render time |
| 8 | App stuck loading | `getSession()` sometimes hung on the web | Added a timeout and simplified the auth check |
| 9 | Hydration warning | Language loaded from storage after the first render | Wait for `isReady` before rendering |
| 10 | Red error overlay in dev | `console.error` is shown as a crash screen in Expo web | Catch the error and show a friendly message instead |
| 11 | Desktop showed a phone tab bar | Not adaptive | Sidebar on desktop, bottom bar on phone |
| 12 | Phone tab icons squeezed to the left | Hidden screens still took up slots in the default tab bar | Custom `MobileTabBar` that draws only the 5 tabs |
| 13 | Phone tab bar not clickable | Navigation API didn't work reliably on the web and the bar sat under the home indicator | `router.navigate`, `usePathname`, safe-area padding, `hitSlop` |
| 14 | "Database error saving new user" | The `handle_new_user` trigger had no `search_path`, so it couldn't find `profiles` | `SECURITY DEFINER SET search_path = public` |
| 15 | "Email rate limit exceeded" | The free plan sends only 3 confirmation emails per hour | Turned email confirmation off |
| 16 | `Alert.alert` did nothing in the browser | React Native Web doesn't support alerts with several buttons | Red/green banners on the page, `window.confirm` on the web |
| 17 | Duplicate "Маршрут" item in Profile | The same menu row was rendered twice | Removed the second one |
| 18 | Sign out did nothing | Same Alert problem | `window.confirm` on the web |
| 19 | Moderation page error | The `place_reports` table was missing in the new project | Created it with RLS |
| 20 | A new place didn't appear in Moderation | The insert used missing columns (`wheelchair_access`…) and moderators had no SELECT policy for pending places | Added the columns and the policy `places_select_mod` |
| 21 | Moderation approve/reject did nothing | Alert on the web | `window.confirm` |
| 22 | Reporting a problem failed | `place_reports` was missing `place_id` and `created_by` | Added the columns |
| 23 | Route card on Home showed "under development" | Leftover placeholder | It now opens `/route` |
| 24 | Map was hidden below the filters | Layout order | Map comes first |
| 25 | A test place "ббю" | Test data | Deleted |

---

## 7. ⚠️ Changes made directly on the live database (not in the migration file)

These SQL changes were run directly on the live Supabase project on 7–8 Dec. **They are not in the migration file yet.** If someone creates a new database from the migration, they would be missing. We should add them as a second migration file, for example `supabase/migrations/20261208000000_fixes.sql`.

```sql
-- 1. Registration fix
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO profiles (id, full_name)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'full_name')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;

-- 2. Problem reports table
CREATE TABLE IF NOT EXISTS public.place_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL,
  description text NOT NULL DEFAULT '',
  address text, latitude double precision, longitude double precision,
  status text NOT NULL DEFAULT 'pending',
  reporter_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  place_id uuid,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.place_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can insert reports" ON public.place_reports FOR INSERT
  TO authenticated WITH CHECK (reporter_id = auth.uid());
CREATE POLICY "Moderators can read reports" ON public.place_reports FOR SELECT
  TO authenticated USING (EXISTS (SELECT 1 FROM public.profiles
  WHERE id = auth.uid() AND role IN ('moderator','admin')));
CREATE POLICY "Moderators can update reports" ON public.place_reports FOR UPDATE
  TO authenticated USING (EXISTS (SELECT 1 FROM public.profiles
  WHERE id = auth.uid() AND role IN ('moderator','admin')));

-- 3. Moderators can see pending places
CREATE POLICY "places_select_mod" ON public.places FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles
  WHERE id = auth.uid() AND role IN ('moderator','admin')));

-- 4. Extra columns used by the Add-place form
ALTER TABLE public.places
  ADD COLUMN IF NOT EXISTS wheelchair_access  boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS step_free_entrance boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS accessible_toilet  boolean DEFAULT false;

-- 5. Payment form fields
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS payer_name  text,
  ADD COLUMN IF NOT EXISTS payer_phone text;
```

Other live changes:
- Email confirmation turned off (`supabase config push`).
- The 3 test accounts were created in SQL and given their roles.
- The test place "ббю" was deleted.

---

## 8. Known limitations (be honest if the teacher asks)

| Area | Current state | How to improve |
|---|---|---|
| Payment | Simulated: no real charge. Card fields are checked but never stored | Integrate Kaspi Pay or a payment provider; never collect card data ourselves |
| Accessibility Index | The `place_scores` view exists but the map uses the raw AI score | Read `place_scores.final_score` on the map |
| Reviews | The table and the index formula exist, but there is no review screen | Add "Пікір қалдыру" (leave a review) to the place card |
| AI chat context | Uses the top 8 places by score, not the places nearest to the user. The list shows score "–" because the code reads `p.score` instead of `p.accessibility_score` | Filter by the user's location and fix the field name |
| Route warnings | Uses the route's bounding box, not a real 50 m buffer around the line | Use PostGIS `ST_DWithin` on the route geometry |
| Route | Needs the `ORS_API_KEY` secret. Without it, no route is returned | Keep the key set |
| Reports | No PDF button on the Reports screen yet; PDF export exists only on Admin → Payments | Reuse the same print-to-PDF approach |
| Scanner accuracy | The eval script and labels exist, but `eval/images/` is empty, so **we have no accuracy numbers yet** | Add about 10–20 labelled photos and run `npx ts-node scripts/eval-scanner.ts` |
| Not built from the original brief | Onboarding slides, large-text mode, dark mode, QR code for Kaspi, receipt upload | Future work |
| Leftover file | `src/app/explore.tsx` (Expo template) is hidden but still in the repo | Can be deleted |

---

## 9. Likely teacher questions and answers

**Q: What does the app do, and who is it for?**
It helps people with disabilities (wheelchair users, blind people, parents with prams, elderly people) find accessible places in Almaty, check any place with a photo, and build barrier-free routes. Businesses and the city get AI reports about accessibility.

**Q: Which features use AI, and is AI the core of them?**
There are six: the Scanner (vision analysis, score and recommendations), the Assistant (chat with real places from the database), the Route explanation and warnings, Business reports, the Moderation helper, and the Accessibility Index. In the Scanner, Reports and Moderation helper, the AI does the main work; without it the feature doesn't exist.

**Q: Which AI model do you use, and why?**
Anthropic Claude `claude-haiku-4-5`. It is fast and cheap, understands images, and writes Kazakh and Russian. The model name is one constant in `supabase/functions/_shared/openai.ts`, so it is easy to change. We had to change it once when Anthropic retired the old model.

**Q: Where is the API key? Can a user steal it?**
No. It is a Supabase secret, and only the server-side Edge Functions use it. The app only calls `supabase.functions.invoke(...)`.

**Q: How does the Scanner work, step by step?**
Photo → base64 → `ai-scan` function → Claude vision with an expert prompt → strict JSON (score, status, objects, problems, recommendations) → saved in `ai_scans` → shown in the UI. The user can mark the result correct or wrong, and that feedback is used to measure accuracy.

**Q: How do you stop the AI from inventing places?**
The prompt tells it to use only the places we give it, and we give it real approved places from the database. Also, when the user asks to find a place, the app searches the database directly without calling the AI.

**Q: What happens if the AI or the network fails?**
Each function has a 30-second timeout and one retry. If the JSON is invalid, it retries once. The app catches errors and shows a friendly message instead of crashing.

**Q: How is data protected? How do roles work?**
With Row Level Security in PostgreSQL. Each table has rules: guests see only approved places, users see their own data, moderators can approve places, admins manage payments. The role is in `profiles.role` and is checked with the `is_role()` function, and also on the server in `ai-report`.

**Q: How does moderation work?**
A new place is saved as `pending`. A moderator opens it, sees the AI hint (duplicates, wrong category, spam), and presses Approve or Reject. Only approved places appear on the map.

**Q: How do payments work? Is it real?**
For the demo it is simulated. The user picks a plan, fills in personal info and a card form, and a `pending` payment is created. The card details are not stored. An admin confirms it, which creates a subscription, and the business features unlock. A real version would connect Kaspi Pay.

**Q: How did you make it work on both phone and computer?**
Expo and React Native Web give us one codebase. Different files can be used for each platform (`map.web.tsx` uses Leaflet, `map.tsx` uses native maps). The layout checks the screen width: a sidebar at 768 px or more, a bottom tab bar below that.

**Q: How is it deployed?**
The web version is exported as a static site with `expo export` and hosted on Vercel, with every route pointing to `index.html`. The backend (database, auth, functions) runs on Supabase.

**Q: What was the hardest part?**
Making the web version behave like the phone version. Alerts and some navigation features don't work the same in the browser. Other hard parts were the database trigger bug during registration (`search_path`), and the AI model being retired by the provider in the middle of the project.

**Q: How do you measure AI quality?**
`scripts/eval-scanner.ts` runs the scanner on labelled photos (`eval/labels.json`) and prints status accuracy and object-detection accuracy. We also collect user "correct/wrong" feedback in `ai_scans.is_correct`. *(Honest note: the test photo set isn't filled in yet.)*

**Q: What would you add next?**
Real Kaspi integration, reviews on places, using the Accessibility Index on the map, PostGIS-based route warnings, PDF export for reports, onboarding, and large-text and dark modes.

---

## 10. Test accounts (live app)

| Role | Email | Password | Sees |
|---|---|---|---|
| Admin | `admin@qaladosty.kz` | `Admin2024` | Moderation + Payments (+ everything) |
| Moderator | `moderator@qaladosty.kz` | `Moder2024` | Moderation |
| Business | `business@qaladosty.kz` | `Business2024` | AI Reports |
| User | register any email on the site | — | Map, Scanner, AI, Route, Pricing |

> These are demo passwords. Change them before making anything public.

---

## 11. 6-minute demo script

1. Open https://qala-dosty.vercel.app → the login screen appears → log in as a **user**, or register live to show the green success message.
2. **Home** → show the design and the stats.
3. **Scanner** → upload a photo of an entrance or ramp → show the score, objects and recommendations → press **Картаға қосу** (add to map).
4. **Map** → the form is already filled from the scan → pick the spot → submit (pending).
5. Log out → log in as **moderator** → **Moderation** → show the AI hint → **Approve** → the place appears on the map.
6. **Route** → A = my location, B = a point → show the route, warnings and AI explanation.
7. **Qala AI** → ask "Жақын жердегі қолжетімді кафе" (an accessible café nearby) or "Пандус талаптары қандай?" (what are the ramp requirements?).
8. Log in as **business** → **AI Reports** → generate a report.
9. As a user → **Pricing** → choose Business → fill in the 2 steps → receipt.
10. Log in as **admin** → **Payments** → **Растау** (confirm) → **↓ PDF**.

---

## 12. How to run it yourself

```bash
npm install
cp .env.example .env      # set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY
npx expo start            # press w = web, i = iOS, a = Android

# If macOS says "bad interpreter: Operation not permitted"
# (the project came from Telegram and is quarantined):
xattr -rd com.apple.quarantine .
```

Backend (needs access to Supabase project `ccbcdvphdltqfcafrxyt`):

```bash
npx supabase login
npx supabase link --project-ref ccbcdvphdltqfcafrxyt
npx supabase db push
npx supabase secrets set ANTHROPIC_API_KEY=...  ORS_API_KEY=...
npx supabase functions deploy ai-scan ai-chat ai-route ai-report ai-moderate
```

Deploy the web version:

```bash
npx expo export --platform web && npx vercel --prod --yes
```

> Note: `.env.example` and `README.md` still mention `OPENAI_API_KEY`. The real secret name is `ANTHROPIC_API_KEY`.

---

## 13. To-do list

- [ ] **Rotate the Anthropic API key.** It was pasted into a chat during setup.
- [ ] Add the live-DB SQL from section 7 as a second migration file.
- [ ] Update `README.md` and `.env.example`: OpenAI → Anthropic, new test-account passwords, Vercel URL.
- [ ] Fix `p.score` → `p.accessibility_score` in `supabase/functions/ai-chat/index.ts`.
- [ ] Add eval photos and run the accuracy script to get numbers for the documentation.
- [ ] Put the project in a Git repository. There is no git history right now.
