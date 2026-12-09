// AI Report edge function – generates a structured accessibility report.
// Input:  { district?, bounds?, place_ids?, language }
// Output: { content (markdown), stats, title }
// Access: requires business/admin role (checked via JWT).

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { callOpenAI } from '../_shared/openai.ts';

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    const anonClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    );

    // Check role
    const { data: { user } } = await anonClient.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const serviceClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: profile } = await serviceClient
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    // Check subscription
    const { data: sub } = await serviceClient
      .from('subscriptions')
      .select('id')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .gte('active_until', new Date().toISOString())
      .maybeSingle();

    const hasAccess =
      profile?.role === 'admin' ||
      profile?.role === 'business' ||
      sub !== null;

    if (!hasAccess) {
      return new Response(JSON.stringify({ error: 'Requires business subscription' }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { district, bounds, place_ids, language = 'kk' } = await req.json() as {
      district?: string;
      bounds?: { minLat: number; maxLat: number; minLng: number; maxLng: number };
      place_ids?: string[];
      language: string;
    };

    // Fetch places
    let query = serviceClient
      .from('places')
      .select('id, name, address, category, accessibility_score, accessibility_status, ai_summary')
      .eq('status', 'approved');

    if (place_ids?.length) {
      query = query.in('id', place_ids);
    } else if (bounds) {
      query = query
        .gte('latitude', bounds.minLat)
        .lte('latitude', bounds.maxLat)
        .gte('longitude', bounds.minLng)
        .lte('longitude', bounds.maxLng);
    }

    const { data: places } = await query;
    const all = places ?? [];

    // Aggregate stats
    const total = all.length;
    const accessible = all.filter((p) => p.accessibility_status === 'accessible').length;
    const partial = all.filter((p) => p.accessibility_status === 'partial').length;
    const inaccessible = all.filter((p) => p.accessibility_status === 'inaccessible').length;
    const avgScore = total > 0
      ? Math.round(all.reduce((s, p) => s + (p.accessibility_score ?? 0), 0) / total)
      : 0;

    const stats = { total, accessible, partial, inaccessible, avgScore };

    // Fetch common problems from ai_scans
    const { data: scans } = await serviceClient
      .from('ai_scans')
      .select('result')
      .in('place_id', all.map((p) => p.id))
      .limit(50);

    const problemFreq: Record<string, number> = {};
    for (const scan of scans ?? []) {
      const objects = (scan.result?.objects ?? []) as { type: string; condition: string }[];
      for (const obj of objects) {
        if (obj.condition !== 'good' && obj.condition !== 'not_detected') {
          problemFreq[obj.type] = (problemFreq[obj.type] ?? 0) + 1;
        }
      }
    }
    const topProblems = Object.entries(problemFreq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([type, count]) => `${type} (${count} жағдай)`);

    const placesList = all
      .slice(0, 20)
      .map((p) => `- ${p.name} | ${p.accessibility_status} | балл: ${p.accessibility_score ?? '?'} | ${p.address}`)
      .join('\n');

    const kkPrompt = `
Алматы қаласының қолжетімділік есебін жаз. Деректер:

Нысандар саны: ${total}
Қолжетімді: ${accessible} (${Math.round(accessible/total*100)||0}%)
Ішінара: ${partial}
Қолжетімсіз: ${inaccessible}
Орташа балл: ${avgScore}/100
Аудан/аймақ: ${district ?? 'жалпы талдау'}

Жиі кездесетін мәселелер:
${topProblems.join('\n') || 'деректер жоқ'}

Нысандар тізімі:
${placesList || 'деректер жоқ'}

Қазақ тілінде Markdown форматта есеп жаз:
1. Басты нәтижелер
2. Негізгі деректер (кесте)
3. Анықталған мәселелер
4. Жедел жөндеу қажет нысандар (приоритет тізімі)
5. Ұсынымдар
6. Ескерту: есеп AI жасады, маман тексеруі керек.
`.trim();

    const ruPrompt = `
Напиши отчёт о доступности городской среды в Алматы. Данные:

Объектов проанализировано: ${total}
Доступных: ${accessible} (${Math.round(accessible/total*100)||0}%)
Частично доступных: ${partial}
Недоступных: ${inaccessible}
Средний балл: ${avgScore}/100
Район/зона: ${district ?? 'общий анализ'}

Частые проблемы:
${topProblems.join('\n') || 'данные отсутствуют'}

Список объектов:
${placesList || 'данные отсутствуют'}

Напиши отчёт в формате Markdown на русском:
1. Ключевые выводы
2. Основные показатели (таблица)
3. Выявленные проблемы
4. Объекты первоочередного ремонта (список приоритетов)
5. Рекомендации
6. Примечание: отчёт сгенерирован AI, требует экспертной проверки.
`.trim();

    const { content } = await callOpenAI({
      messages: [{ role: 'user', content: language === 'kk' ? kkPrompt : ruPrompt }],
      max_tokens: 2000,
    });

    const title = language === 'kk'
      ? `Қолжетімділік есебі – ${district ?? 'Алматы'} (${new Date().toLocaleDateString('kk-KZ')})`
      : `Отчёт о доступности – ${district ?? 'Алматы'} (${new Date().toLocaleDateString('ru-RU')})`;

    // Save report
    await serviceClient.from('reports').insert({
      user_id: user.id,
      title,
      district,
      scope: { bounds, place_ids, stats },
      content,
    });

    return new Response(
      JSON.stringify({ content, title, stats }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('ai-report error:', err);
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
