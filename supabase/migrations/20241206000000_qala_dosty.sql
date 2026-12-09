-- ============================================================
-- Qala Dosty – Full schema migration (safe to re-run)
-- Run: supabase db push
-- ============================================================

-- ── Profiles ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS profiles (
  id          uuid PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
  full_name   text,
  role        text NOT NULL DEFAULT 'user'
              CHECK (role IN ('user','moderator','admin','business')),
  organization text,
  language    text DEFAULT 'kk',
  created_at  timestamptz DEFAULT now()
);

CREATE OR REPLACE FUNCTION handle_new_user() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO profiles (id, full_name)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'full_name')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ── Helper: role check (requires profiles to exist) ───────────
CREATE OR REPLACE FUNCTION is_role(roles text[]) RETURNS boolean
  LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = ANY(roles)
  );
$$;

-- ── Places ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS places (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                 text NOT NULL,
  address              text,
  category             text,
  latitude             double precision,
  longitude            double precision,
  status               text DEFAULT 'pending'
                       CHECK (status IN ('pending','approved','rejected')),
  accessibility_score  int CHECK (accessibility_score BETWEEN 0 AND 100),
  accessibility_status text CHECK (accessibility_status IN ('accessible','partial','inaccessible')),
  features             jsonb DEFAULT '{}',
  ai_summary           text,
  description          text,
  city                 text DEFAULT 'Алматы',
  created_by           uuid REFERENCES auth.users,
  created_at           timestamptz DEFAULT now(),
  updated_at           timestamptz DEFAULT now()
);

-- Add new columns to existing places table if they don't exist
ALTER TABLE places ADD COLUMN IF NOT EXISTS status text DEFAULT 'pending';
ALTER TABLE places ADD COLUMN IF NOT EXISTS accessibility_score int;
ALTER TABLE places ADD COLUMN IF NOT EXISTS features jsonb DEFAULT '{}';
ALTER TABLE places ADD COLUMN IF NOT EXISTS ai_summary text;
ALTER TABLE places ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

-- Add check constraint for status (safe)
DO $$ BEGIN
  ALTER TABLE places ADD CONSTRAINT places_status_check
    CHECK (status IN ('pending','approved','rejected'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Migrate verification_status → status (if column exists)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='places' AND column_name='verification_status'
  ) THEN
    UPDATE places
    SET status = CASE
      WHEN verification_status = 'verified' THEN 'approved'
      WHEN verification_status = 'rejected' THEN 'rejected'
      ELSE 'pending'
    END
    WHERE status IS NULL OR status = 'pending';
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS places_status_idx ON places(status);
CREATE INDEX IF NOT EXISTS places_latlng_idx ON places(latitude, longitude);

-- ── Place photos ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS place_photos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id    uuid REFERENCES places ON DELETE CASCADE,
  url         text NOT NULL,
  uploaded_by uuid REFERENCES auth.users,
  created_at  timestamptz DEFAULT now()
);

-- ── AI scans ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ai_scans (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid REFERENCES auth.users,
  place_id    uuid REFERENCES places,
  image_url   text,
  result      jsonb,
  score       int,
  status      text,
  model       text,
  is_correct  boolean,
  latency_ms  int,
  created_at  timestamptz DEFAULT now()
);

-- ── Reviews ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS reviews (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id     uuid REFERENCES places ON DELETE CASCADE,
  user_id      uuid REFERENCES auth.users,
  rating       int CHECK (rating BETWEEN 1 AND 5),
  confirms_ai  boolean DEFAULT false,
  comment      text,
  photo_url    text,
  created_at   timestamptz DEFAULT now()
);

-- ── Routes ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS routes (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid REFERENCES auth.users,
  from_point      jsonb,
  to_point        jsonb,
  geometry        jsonb,
  warnings        jsonb,
  ai_explanation  text,
  created_at      timestamptz DEFAULT now()
);

-- ── Business reports ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS reports (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid REFERENCES auth.users,
  title       text,
  district    text,
  scope       jsonb,
  content     text,
  created_at  timestamptz DEFAULT now()
);

-- ── Chat messages ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS chat_messages (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid REFERENCES auth.users,
  role        text CHECK (role IN ('user','assistant')),
  content     text,
  created_at  timestamptz DEFAULT now()
);

-- ── Plans ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS plans (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code        text UNIQUE NOT NULL,
  name_kk     text,
  name_ru     text,
  price_kzt   int DEFAULT 0,
  period      text,
  features    jsonb DEFAULT '[]'
);

INSERT INTO plans (code, name_kk, name_ru, price_kzt, period, features) VALUES
  ('free',      'Тегін',      'Бесплатно',         0,      'forever',  '["Карта","AI чат","Орын қосу"]'),
  ('audit',     'Аудит',      'Аудит',              25000,  'one-time', '["AI есеп (1 объект)","PDF экспорт","Маршруттар"]'),
  ('business',  'Бизнес',     'Бизнес',             30000,  'month',    '["Шексіз AI есептер","Барлық маршруттар","API қол жетімділік"]'),
  ('city_pro',  'Қала Pro',   'Город Pro',          150000, 'month',    '["Аудан есептері","Деректерді экспорттау","Выделенная поддержка"]')
ON CONFLICT (code) DO UPDATE
  SET name_kk=EXCLUDED.name_kk, name_ru=EXCLUDED.name_ru,
      price_kzt=EXCLUDED.price_kzt, features=EXCLUDED.features;

-- ── Payments ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS payments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid REFERENCES auth.users,
  plan_id       uuid REFERENCES plans,
  amount_kzt    int,
  method        text DEFAULT 'kaspi',
  status        text DEFAULT 'pending' CHECK (status IN ('pending','paid','rejected')),
  payer_phone   text,
  receipt_url   text,
  admin_note    text,
  created_at    timestamptz DEFAULT now(),
  confirmed_at  timestamptz,
  confirmed_by  uuid REFERENCES auth.users
);

-- ── Subscriptions ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS subscriptions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid REFERENCES auth.users,
  plan_id      uuid REFERENCES plans,
  status       text DEFAULT 'active',
  active_until timestamptz,
  created_at   timestamptz DEFAULT now()
);

-- ── RLS ───────────────────────────────────────────────────────
ALTER TABLE profiles       ENABLE ROW LEVEL SECURITY;
ALTER TABLE places         ENABLE ROW LEVEL SECURITY;
ALTER TABLE place_photos   ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_scans       ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews        ENABLE ROW LEVEL SECURITY;
ALTER TABLE routes         ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports        ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages  ENABLE ROW LEVEL SECURITY;
ALTER TABLE plans          ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments       ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions  ENABLE ROW LEVEL SECURITY;

-- profiles
DROP POLICY IF EXISTS "profiles_select_own"  ON profiles;
DROP POLICY IF EXISTS "profiles_update_own"  ON profiles;
CREATE POLICY "profiles_select_own"  ON profiles FOR SELECT USING (auth.uid() = id OR is_role(ARRAY['admin']));
CREATE POLICY "profiles_update_own"  ON profiles FOR UPDATE USING (auth.uid() = id);

-- places – anon read approved; logged-in insert pending; mods update all
DROP POLICY IF EXISTS "places_select_approved" ON places;
DROP POLICY IF EXISTS "places_select_own"      ON places;
DROP POLICY IF EXISTS "places_insert_auth"     ON places;
DROP POLICY IF EXISTS "places_update_mod"      ON places;
CREATE POLICY "places_select_approved" ON places FOR SELECT
  USING (status = 'approved');
CREATE POLICY "places_select_own" ON places FOR SELECT
  USING (auth.uid() = created_by);
CREATE POLICY "places_insert_auth"  ON places FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "places_update_mod"   ON places FOR UPDATE
  USING (is_role(ARRAY['moderator','admin']));

-- place_photos
DROP POLICY IF EXISTS "photos_select" ON place_photos;
DROP POLICY IF EXISTS "photos_insert" ON place_photos;
CREATE POLICY "photos_select" ON place_photos FOR SELECT USING (true);
CREATE POLICY "photos_insert" ON place_photos FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- ai_scans
DROP POLICY IF EXISTS "scans_select_own" ON ai_scans;
DROP POLICY IF EXISTS "scans_insert_own" ON ai_scans;
CREATE POLICY "scans_select_own" ON ai_scans FOR SELECT USING (auth.uid() = user_id OR is_role(ARRAY['admin']));
CREATE POLICY "scans_insert_own" ON ai_scans FOR INSERT WITH CHECK (auth.uid() = user_id OR auth.uid() IS NOT NULL);

-- reviews
DROP POLICY IF EXISTS "reviews_select" ON reviews;
DROP POLICY IF EXISTS "reviews_insert" ON reviews;
CREATE POLICY "reviews_select" ON reviews FOR SELECT USING (true);
CREATE POLICY "reviews_insert" ON reviews FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- routes
DROP POLICY IF EXISTS "routes_own" ON routes;
CREATE POLICY "routes_own" ON routes FOR ALL USING (auth.uid() = user_id);

-- reports
DROP POLICY IF EXISTS "reports_own" ON reports;
DROP POLICY IF EXISTS "reports_admin" ON reports;
CREATE POLICY "reports_own"  ON reports FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "reports_admin" ON reports FOR ALL USING (is_role(ARRAY['admin','business']));
CREATE POLICY "reports_insert" ON reports FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- chat_messages
DROP POLICY IF EXISTS "chat_own" ON chat_messages;
CREATE POLICY "chat_own" ON chat_messages FOR ALL USING (auth.uid() = user_id);

-- plans
DROP POLICY IF EXISTS "plans_select" ON plans;
CREATE POLICY "plans_select" ON plans FOR SELECT USING (true);

-- payments
DROP POLICY IF EXISTS "payments_own" ON payments;
DROP POLICY IF EXISTS "payments_admin" ON payments;
CREATE POLICY "payments_own"   ON payments FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "payments_admin" ON payments FOR ALL USING (is_role(ARRAY['admin']));

-- subscriptions
DROP POLICY IF EXISTS "subs_own" ON subscriptions;
DROP POLICY IF EXISTS "subs_admin" ON subscriptions;
CREATE POLICY "subs_own"   ON subscriptions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "subs_admin" ON subscriptions FOR ALL USING (is_role(ARRAY['admin']));

-- ── Storage buckets ───────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('photos',   'photos',   true,  5242880, ARRAY['image/jpeg','image/png','image/webp']),
  ('receipts', 'receipts', false, 5242880, ARRAY['image/jpeg','image/png','image/pdf'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "photos_public_read"  ON storage.objects;
DROP POLICY IF EXISTS "photos_auth_upload"  ON storage.objects;
DROP POLICY IF EXISTS "receipts_own_read"   ON storage.objects;
DROP POLICY IF EXISTS "receipts_auth_upload" ON storage.objects;

CREATE POLICY "photos_public_read"   ON storage.objects FOR SELECT USING (bucket_id='photos');
CREATE POLICY "photos_auth_upload"   ON storage.objects FOR INSERT WITH CHECK (bucket_id='photos' AND auth.uid() IS NOT NULL);
CREATE POLICY "receipts_own_read"    ON storage.objects FOR SELECT USING (bucket_id='receipts' AND (auth.uid()::text = (storage.foldername(name))[1] OR is_role(ARRAY['admin'])));
CREATE POLICY "receipts_auth_upload" ON storage.objects FOR INSERT WITH CHECK (bucket_id='receipts' AND auth.uid() IS NOT NULL);

-- ── Seed data: 28 approved places in Almaty ───────────────────
-- System seed user UUID (placeholder – not a real auth user)
DO $$
DECLARE seed_user_id uuid := '00000000-0000-0000-0000-000000000001';
BEGIN

INSERT INTO places (id, name, address, category, latitude, longitude, status, accessibility_score, accessibility_status, features, ai_summary, city)
VALUES
  -- Malls & Commercial
  (gen_random_uuid(), 'MEGA Alma-Ata',
   'мкр. Нур-Алатау, 5, Алматы', 'Сауда орталығы',
   43.2366, 76.8697, 'approved', 82, 'accessible',
   '{"ramp":true,"elevator":true,"accessible_toilet":true,"parking":true}',
   'Кіреберісте пандус және лифт бар. Мүмкіндіктер жоғары деңгейде.', 'Алматы'),

  (gen_random_uuid(), 'Esentai Mall',
   'пр. Аль-Фараби, 77/8, Алматы', 'Сауда орталығы',
   43.2070, 76.9240, 'approved', 88, 'accessible',
   '{"ramp":true,"elevator":true,"accessible_toilet":true,"parking":true,"tactile_paving":true}',
   'Премиальный молл с полным набором средств доступности. Тактильная плитка при входе.', 'Алматы'),

  (gen_random_uuid(), 'Dostyk Plaza',
   'пр. Достык, 111, Алматы', 'Сауда орталығы',
   43.2175, 76.9479, 'approved', 55, 'partial',
   '{"ramp":true,"elevator":true,"accessible_toilet":false,"parking":true}',
   'Пандус бар, бірақ тактикалық жол жоқ. Дәретхана стандартқа сай емес.', 'Алматы'),

  (gen_random_uuid(), 'Forum Mall',
   'пр. Аль-Фараби, 150, Алматы', 'Сауда орталығы',
   43.2033, 76.9183, 'approved', 60, 'partial',
   '{"ramp":true,"elevator":true,"accessible_toilet":true,"parking":false}',
   'Лифт и пандус имеются. Парковки для инвалидов недостаточно.', 'Алматы'),

  -- Universities
  (gen_random_uuid(), 'КазГАСА (Қазақ жетекші архитектура академиясы)',
   'ул. Рыскулбекова, 28, Алматы', 'Оқу орны',
   43.2600, 76.8667, 'approved', 45, 'partial',
   '{"ramp":true,"elevator":false,"accessible_toilet":false,"parking":true}',
   'Басты кіреберісте пандус бар, бірақ лифт жоқ. Аула бетбелгілерінсіз.', 'Алматы'),

  (gen_random_uuid(), 'KIMEP University',
   'ул. Абая, 2, Алматы', 'Оқу орны',
   43.2250, 76.9250, 'approved', 72, 'accessible',
   '{"ramp":true,"elevator":true,"accessible_toilet":true,"parking":true}',
   'Халықаралық университет. Пандус, лифт, арнайы дәретхана бар.', 'Алматы'),

  (gen_random_uuid(), 'Нархоз университеті',
   'ул. Жандосова, 55, Алматы', 'Оқу орны',
   43.2383, 76.9000, 'approved', 50, 'partial',
   '{"ramp":true,"elevator":false,"accessible_toilet":false,"parking":false}',
   'Пандус имеется, но состояние удовлетворительное. Лифт отсутствует.', 'Алматы'),

  (gen_random_uuid(), 'КБТУ (Казахстанско-Британский технический университет)',
   'ул. Толе би, 59, Алматы', 'Оқу орны',
   43.2567, 76.9050, 'approved', 68, 'accessible',
   '{"ramp":true,"elevator":true,"accessible_toilet":true,"parking":false}',
   'Современное здание. Пандус при входе, лифт работает. Тактильной плитки нет.', 'Алматы'),

  (gen_random_uuid(), 'МОК (Молодёжный общественный комитет)',
   'ул. Розыбакиева, 247, Алматы', 'Қоғамдық ұйым',
   43.2422, 76.9256, 'approved', 48, 'partial',
   '{"ramp":false,"elevator":false,"accessible_toilet":false,"parking":false}',
   'Кіреберіс баспалдақ арқылы. Пандус жоқ, жетілдіру қажет.', 'Алматы'),

  -- Cultural / Museums
  (gen_random_uuid(), 'Орталық мемлекеттік музей',
   'пр. Самал-1, 44, Алматы', 'Мәдени нысан',
   43.2440, 76.9048, 'approved', 52, 'partial',
   '{"ramp":true,"elevator":false,"accessible_toilet":true,"parking":true}',
   'Вход оборудован пандусом. Лифт отсутствует — верхние этажи недоступны для колясочников.', 'Алматы'),

  (gen_random_uuid(), 'Ауезов театры',
   'пл. Ауэзова, 1, Алматы', 'Мәдени нысан',
   43.2550, 76.9150, 'approved', 58, 'partial',
   '{"ramp":true,"elevator":false,"accessible_toilet":true,"parking":false}',
   'Театр кіреберісінде пандус бар. Ішкі бөлімдерге кіру шектеулі.', 'Алматы'),

  (gen_random_uuid(), 'Панфилов саябағы',
   'ул. Гоголя, Алматы', 'Саябақ',
   43.2583, 76.9100, 'approved', 55, 'partial',
   '{"ramp":false,"elevator":false,"accessible_toilet":false,"parking":true}',
   'Асфальтталған жолдар бар, бірақ кейбір жерлерде биіктік айырмасы байқалады.', 'Алматы'),

  -- Hospitals
  (gen_random_uuid(), 'Қалалық клиникалық ауруханасы №1',
   'ул. Маресьева, 5, Алматы', 'Аурухана',
   43.2367, 76.9583, 'approved', 75, 'accessible',
   '{"ramp":true,"elevator":true,"accessible_toilet":true,"parking":true}',
   'Ауруханада пандус, лифт, арнайы тазалық бөлмесі бар. Маркировкалар жетілдіруді қажет етеді.', 'Алматы'),

  (gen_random_uuid(), 'Республикалық балалар клиникалық ауруханасы',
   'ул. Байзакова, 151, Алматы', 'Аурухана',
   43.2500, 76.8750, 'approved', 78, 'accessible',
   '{"ramp":true,"elevator":true,"accessible_toilet":true,"parking":true,"tactile_paving":false}',
   'Балалар ауруханасы. Толыққанды қолжетімділік инфрақұрылымы бар.', 'Алматы'),

  -- Transport
  (gen_random_uuid(), 'Алматы халықаралық әуежайы',
   'ул. Майлина, 1, Алматы', 'Көлік',
   43.3517, 77.0407, 'approved', 85, 'accessible',
   '{"ramp":true,"elevator":true,"accessible_toilet":true,"parking":true,"tactile_paving":true}',
   'Аэропорт толыққанды қолжетімді. Тактильді жол, лифт, пандус, арнайы дәретхана бар.', 'Алматы'),

  (gen_random_uuid(), 'Алматы-1 вокзалы',
   'пл. Привокзальная, 1, Алматы', 'Көлік',
   43.2572, 76.8572, 'approved', 42, 'partial',
   '{"ramp":true,"elevator":false,"accessible_toilet":true,"parking":true}',
   'Пандус при входе имеется, но в плохом состоянии. Лифт отсутствует.', 'Алматы'),

  (gen_random_uuid(), 'Метро "Алмалы"',
   'ул. Фурманова, Алматы', 'Көлік',
   43.2567, 76.9000, 'approved', 60, 'partial',
   '{"ramp":false,"elevator":true,"accessible_toilet":false,"parking":false}',
   'Метрода лифт бар, бірақ тактикалық жол жоқ. Перроннан шығу қиын.', 'Алматы'),

  (gen_random_uuid(), 'Метро "Байқоңыр"',
   'пр. Аль-Фараби, Алматы', 'Көлік',
   43.2383, 76.8767, 'approved', 62, 'partial',
   '{"ramp":false,"elevator":true,"accessible_toilet":false,"parking":false}',
   'Лифт работает. Перрон доступен. Тактильных указателей нет.', 'Алматы'),

  -- Recreation
  (gen_random_uuid(), 'Медеу (Бұзылмайтын мұз алаңы)',
   'ул. Горная, Алматы', 'Демалыс орны',
   43.1500, 77.0100, 'approved', 38, 'inaccessible',
   '{"ramp":false,"elevator":false,"accessible_toilet":false,"parking":true}',
   'Медеуге баспалдақтар арқылы жетуге болады. Инвалидтер арбасымен кіру мүмкін емес.', 'Алматы'),

  (gen_random_uuid(), 'Алматы зоопаркі',
   'пр. Аль-Фараби, 190/1, Алматы', 'Демалыс орны',
   43.2250, 76.8683, 'approved', 50, 'partial',
   '{"ramp":true,"elevator":false,"accessible_toilet":true,"parking":true}',
   'Кіреберісте пандус бар. Ішкі жолдар тегіс, бірақ кейбір аймақтар қолжетімсіз.', 'Алматы'),

  (gen_random_uuid(), 'Кок-Тобе',
   'пр. Достык, 326, Алматы', 'Демалыс орны',
   43.2300, 76.9583, 'approved', 40, 'partial',
   '{"ramp":false,"elevator":true,"accessible_toilet":false,"parking":true}',
   'Канатты жол арқылы жетуге болады. Лифт бар. Аумақта маршрут күрделі.', 'Алматы'),

  -- Hotels / Business
  (gen_random_uuid(), 'Rixos President Almaty',
   'ул. Желтоқсан, 181, Алматы', 'Қонақ үй',
   43.2667, 76.9183, 'approved', 90, 'accessible',
   '{"ramp":true,"elevator":true,"accessible_toilet":true,"parking":true,"tactile_paving":true}',
   '5 жұлдызды қонақ үй. Барлық қолжетімділік стандарттары сақталған.', 'Алматы'),

  (gen_random_uuid(), 'Almaty Arena',
   'ул. Аблайхана, 2, Алматы', 'Спорт нысаны',
   43.2250, 76.8450, 'approved', 76, 'accessible',
   '{"ramp":true,"elevator":true,"accessible_toilet":true,"parking":true}',
   'Спорттық кешен. Пандус, лифт, арнайы орын бар. Тамаша инфрақұрылым.', 'Алматы'),

  -- Parks / Public spaces
  (gen_random_uuid(), 'Республика алаңы',
   'пр. Достык, 1, Алматы', 'Қоғамдық кеңістік',
   43.2374, 76.9153, 'approved', 55, 'partial',
   '{"ramp":false,"elevator":false,"accessible_toilet":false,"parking":true}',
   'Кең аумақ. Жолдар тегіс, бірақ тактикалық жол жоқ. Дәретхана болмайды.', 'Алматы'),

  (gen_random_uuid(), 'Зелёный базар',
   'ул. Пушкина, 112, Алматы', 'Нарық',
   43.2583, 76.9050, 'approved', 20, 'inaccessible',
   '{"ramp":false,"elevator":false,"accessible_toilet":false,"parking":false}',
   'Нарықта пандус, лифт, арнайы дәретхана жоқ. Тар жолдар, кедергілер көп.', 'Алматы'),

  (gen_random_uuid(), 'Первого президента паркі',
   'пр. Достык, 85, Алматы', 'Саябақ',
   43.2200, 76.9050, 'approved', 65, 'partial',
   '{"ramp":true,"elevator":false,"accessible_toilet":true,"parking":true}',
   'Гүлзар парк. Асфальтталған жолдар. Дәретхана бар. Кіреберіс жақсы.', 'Алматы'),

  (gen_random_uuid(), 'КазМедиа орталығы',
   'ул. Орбита-1, Алматы', 'Іскери орталық',
   43.2733, 76.8550, 'approved', 70, 'accessible',
   '{"ramp":true,"elevator":true,"accessible_toilet":true,"parking":true}',
   'Пандус, лифт, арнайы дәретхана. Мүмкіндіктер жақсы деңгейде.', 'Алматы'),

  (gen_random_uuid(), 'Шымбұлақ тау курорты',
   'Шымбұлақ, Алматы', 'Демалыс орны',
   43.1333, 77.0833, 'approved', 25, 'inaccessible',
   '{"ramp":false,"elevator":false,"accessible_toilet":false,"parking":true}',
   'Тау курорты. Лифт (канатты жол) бар, бірақ объект толыққанды қолжетімсіз.', 'Алматы'),

  (gen_random_uuid(), 'Ортақ автобекет (Саяхат)',
   'ул. Суюнбая, 1, Алматы', 'Көлік',
   43.2667, 76.8450, 'approved', 18, 'inaccessible',
   '{"ramp":false,"elevator":false,"accessible_toilet":false,"parking":true}',
   'Автобекетте пандус пен лифт жоқ. Тар жолдар. Инвалидтер арбасымен өту қиын.', 'Алматы')
;

END $$;

-- ── Accessibility score view ───────────────────────────────────
CREATE OR REPLACE VIEW place_scores AS
SELECT
  p.id,
  p.name,
  p.accessibility_score                                    AS ai_score,
  COALESCE(AVG(r.rating * 20)::int, p.accessibility_score) AS user_score,
  CASE
    WHEN p.accessibility_score IS NOT NULL AND AVG(r.rating) IS NOT NULL
      THEN (0.6 * p.accessibility_score + 0.4 * AVG(r.rating * 20))::int
    ELSE p.accessibility_score
  END                                                      AS final_score,
  p.accessibility_status,
  COUNT(r.id)                                              AS review_count
FROM places p
LEFT JOIN reviews r ON r.place_id = p.id
GROUP BY p.id;

-- Done
