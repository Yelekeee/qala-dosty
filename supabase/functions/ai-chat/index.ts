// AI Chat edge function – replaces the old qala-ai Gemini function.
// Input:  { question, language, history[], location? }
// Output: { reply, referenced_place_ids[] }

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { callOpenAI } from '../_shared/openai.ts';

// Knowledge base loaded at cold-start (bundled as inline string in production).
// Place the actual file content in knowledge/qala_dosty_kb.md.
const KB_INLINE = `
# Qala Dosty – Білім қоры / База знаний

## Қосымша туралы / О приложении
Qala Dosty — Алматыдағы қалалық қолжетімділік картасы. Мүмкіндігі шектеулі адамдар
үшін ыңғайлы орындарды тауып, бөлісуге, маршрут құруға және AI арқылы кез-келген
нысанды тексеруге мүмкіндік береді.

## Терминдер / Термины
- **Пандус (ramp)** – Баспалдақтарды алмастыратын еңісті бетбелгі.
- **Тактильді жол** – Соқыр немесе нашар көретін адамдарға арналған жердегі бетбелгі.
- **Поребрик-кесу (curb cut)** – Тротуар мен жол деңгейін теңестіру.
- **Арнайы дәретхана** – Инвалид арбасымен кіруге арналған дәретхана.
- **Есік еніне талаптар** – Кем дегенде 90 см болуы керек.

## Жиі қойылатын сұрақтар / FAQ
**Орын қалай қосамын?** Картаны ашып, ＋ Орын қосу батырмасын басып, нүктені белгілеп,
нысан туралы толтыр. Жіберілген орын модерация өтеді.

**Қолжетімділік балы қалай есептеледі?** AI суретті талдап 0–100 балл береді.
70+ = Қолжетімді, 40–69 = Ішінара, < 40 = Қолжетімсіз.

**Маршрут қалай құрамын?** Карта экранында немесе Маршрут бетінде A және B нүктелерін
таңдап, «Маршрут табу» батырмасын бас. AI кедергілер туралы ескертеді.

**AI есеп деген не?** Business/City Pro жазылымы бар пайдаланушылар аудан немесе
нысандар тізімі бойынша AI есеп ала алады. PDF-ке шығаруға болады.

## Байланыс / Контакты
support@qaladosty.kz
`.trim();

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const {
      question = '',
      language = 'kk',
      history = [],
      location,
    } = body as {
      question: string;
      language: string;
      history: { role: string; content: string }[];
      location?: { latitude: number; longitude: number };
    };

    // Retrieve relevant places from DB
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    let placesContext = '';
    try {
      const { data: places } = await supabase
        .from('places')
        .select('id, name, address, category, accessibility_score, accessibility_status, ai_summary')
        .eq('status', 'approved')
        .order('accessibility_score', { ascending: false })
        .limit(8);

      if (places && places.length > 0) {
        placesContext = places
          .map((p) =>
            `• ${p.name} [${p.category}] – ${p.address} | ${language === 'kk' ? 'Балл' : 'Балл'}: ${p.score ?? '–'} | ${p.accessibility_status} | id:${p.id}`
          )
          .join('\n');
      }
    } catch (_) { /* non-fatal */ }

    const systemPrompt = [
      `You are Qala Dosty, an AI accessibility assistant for the city of Almaty, Kazakhstan.`,
      `Answer in ${language === 'kk' ? 'Kazakh' : 'Russian'}.`,
      `You help users find accessible places, understand accessibility standards, plan routes, and use the Qala Dosty app.`,
      `Keep answers concise (3–5 sentences max). Never invent places — only reference places from the context below.`,
      `If the user asks about a place not in the list, say you don't have data and suggest they add it.`,
      ``,
      `=== Knowledge base ===`,
      KB_INLINE,
      ``,
      `=== Approved places (top 8) ===`,
      placesContext || (language === 'kk' ? 'Расталған орындар жоқ.' : 'Нет подтверждённых мест.'),
    ].join('\n');

    // Keep last 10 messages
    const trimmedHistory = history.slice(-10);

    const { content: reply, latency_ms } = await callOpenAI({
      messages: [
        { role: 'system', content: systemPrompt },
        ...trimmedHistory.map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        })),
        { role: 'user', content: question },
      ],
      max_tokens: 600,
    });

    // Extract referenced place IDs mentioned in reply
    const referenced_place_ids: string[] = [];
    const uuidRegex = /id:([0-9a-f-]{36})/gi;
    let match: RegExpExecArray | null;
    while ((match = uuidRegex.exec(reply)) !== null) {
      referenced_place_ids.push(match[1]);
    }

    // Save messages (best-effort)
    const authHeader = req.headers.get('Authorization') ?? '';
    try {
      const { data: { user } } = await createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_ANON_KEY')!,
        { global: { headers: { Authorization: authHeader } } }
      ).auth.getUser();

      if (user?.id) {
        await supabase.from('chat_messages').insert([
          { user_id: user.id, role: 'user', content: question },
          { user_id: user.id, role: 'assistant', content: reply },
        ]);
      }
    } catch (_) { /* non-fatal */ }

    return new Response(
      JSON.stringify({ reply, referenced_place_ids, latency_ms }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('ai-chat error:', err);
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
