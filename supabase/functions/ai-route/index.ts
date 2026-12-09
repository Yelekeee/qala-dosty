// AI Route edge function.
// Input:  { from: {latitude, longitude}, to: {latitude, longitude}, language }
// Output: { geometry, distance_m, duration_s, warnings, ai_explanation }

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { callOpenAI } from '../_shared/openai.ts';

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { from, to, language = 'kk' } = await req.json() as {
      from: { latitude: number; longitude: number };
      to: { latitude: number; longitude: number };
      language: string;
    };

    if (!from || !to) {
      return new Response(
        JSON.stringify({ error: 'from and to required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const orsKey = Deno.env.get('ORS_API_KEY') ?? '';
    let geometry = null;
    let distance_m = 0;
    let duration_s = 0;
    let routeSteps: string[] = [];

    // Try wheelchair profile first, fall back to foot-walking
    const profiles = ['wheelchair', 'foot-walking'];
    for (const profile of profiles) {
      try {
        const orsRes = await fetch(
          `https://api.openrouteservice.org/v2/directions/${profile}/geojson`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(orsKey ? { Authorization: orsKey } : {}),
            },
            body: JSON.stringify({
              coordinates: [
                [from.longitude, from.latitude],
                [to.longitude, to.latitude],
              ],
              language: language === 'kk' ? 'ru' : 'ru',
            }),
          }
        );

        if (orsRes.ok) {
          const orsData = await orsRes.json();
          const feature = orsData.features?.[0];
          if (feature) {
            geometry = feature.geometry;
            const summary = feature.properties?.summary;
            distance_m = summary?.distance ?? 0;
            duration_s = summary?.duration ?? 0;
            routeSteps = (feature.properties?.segments?.[0]?.steps ?? []).map(
              (s: { instruction: string }) => s.instruction
            );
            break;
          }
        }
      } catch (_) {
        continue;
      }
    }

    // Find warnings: inaccessible/partial places within ~50 m of route bbox
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const minLat = Math.min(from.latitude, to.latitude) - 0.001;
    const maxLat = Math.max(from.latitude, to.latitude) + 0.001;
    const minLng = Math.min(from.longitude, to.longitude) - 0.001;
    const maxLng = Math.max(from.longitude, to.longitude) + 0.001;

    const { data: nearbyPlaces } = await supabase
      .from('places')
      .select('id, name, address, accessibility_status, accessibility_score')
      .eq('status', 'approved')
      .neq('accessibility_status', 'accessible')
      .gte('latitude', minLat)
      .lte('latitude', maxLat)
      .gte('longitude', minLng)
      .lte('longitude', maxLng);

    const warnings = (nearbyPlaces ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      address: p.address,
      status: p.accessibility_status,
      score: p.accessibility_score,
    }));

    // AI explanation
    const distanceKm = (distance_m / 1000).toFixed(1);
    const durationMin = Math.ceil(duration_s / 60);

    const prompt = language === 'kk'
      ? `Маршрут: ${distanceKm} км, шамамен ${durationMin} минут жаяу.
         Маршрут бойында ${warnings.length} кедергісі бар нысан табылды:
         ${warnings.map((w) => `${w.name} (${w.status})`).join(', ') || 'кедергі жоқ'}.
         Пайдаланушыға маршрут туралы қысқаша, дос сияқты хабарлама жаз. Максимум 3 сөйлем.`
      : `Маршрут: ${distanceKm} км, примерно ${durationMin} минут пешком.
         На маршруте найдено ${warnings.length} объектов с проблемами доступности:
         ${warnings.map((w) => `${w.name} (${w.status})`).join(', ') || 'препятствий нет'}.
         Напиши короткое дружелюбное сообщение о маршруте для пользователя. Максимум 3 предложения.`;

    const { content: ai_explanation } = await callOpenAI({
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 300,
    });

    // Save route
    const authHeader = req.headers.get('Authorization') ?? '';
    try {
      const { data: { user } } = await createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_ANON_KEY')!,
        { global: { headers: { Authorization: authHeader } } }
      ).auth.getUser();

      if (user?.id) {
        await supabase.from('routes').insert({
          user_id: user.id,
          from_point: from,
          to_point: to,
          geometry,
          warnings,
          ai_explanation,
        });
      }
    } catch (_) { /* non-fatal */ }

    return new Response(
      JSON.stringify({ geometry, distance_m, duration_s, warnings, ai_explanation, steps: routeSteps }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('ai-route error:', err);
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
