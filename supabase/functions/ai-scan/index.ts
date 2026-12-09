// AI Scanner edge function – analyses a photo for accessibility features.
// Input:  { image_url?, base64?, mime_type?, latitude?, longitude?, place_id?, language }
// Output: { score, status, objects, problems, recommendations, valid, latency_ms }

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { callOpenAIJson, MODEL } from '../_shared/openai.ts';

const SYSTEM_PROMPT = (language: string) => `
You are an urban accessibility expert for people with disabilities in Kazakhstan.
Analyse the photo of an urban environment.

Detect the following elements: ramps, tactile paving, curbs/kerbs, stairs, pedestrian crossings,
entrances/doors, sidewalk obstacles (poles, parked cars, potholes, narrow passages),
handrails, elevators/lifts, benches, signs.

For each detected element return:
- type: element type in ${language === 'kk' ? 'Kazakh' : 'Russian'}
- condition: "good" | "damaged" | "non-compliant" | "not_detected"
- confidence: 0.0 – 1.0
- problem: short problem description in ${language === 'kk' ? 'Kazakh' : 'Russian'} (or null if no problem)

IMPORTANT: Never claim an object is absent just because it is not visible – mark it "not_detected".

Compute:
- accessibility_score: integer 0–100
  (accessible ≥ 70, partial 40–69, inaccessible < 40)
- accessibility_status: "accessible" | "partial" | "inaccessible"
- recommendations: array of exactly 3 concrete, actionable improvements in ${language === 'kk' ? 'Kazakh' : 'Russian'}

If the photo is NOT an urban/outdoor scene, return { "valid": false, "reason": "..." }.

Respond ONLY with valid JSON in this exact shape:
{
  "valid": true,
  "accessibility_score": 72,
  "accessibility_status": "partial",
  "objects": [
    { "type": "...", "condition": "good", "confidence": 0.9, "problem": null }
  ],
  "problems": ["..."],
  "recommendations": ["...", "...", "..."]
}
`.trim();

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const {
      image_url,
      base64,
      mime_type = 'image/jpeg',
      latitude,
      longitude,
      place_id,
      language = 'kk',
    } = body as {
      image_url?: string;
      base64?: string;
      mime_type?: string;
      latitude?: number;
      longitude?: number;
      place_id?: string;
      language?: string;
    };

    if (!image_url && !base64) {
      return new Response(
        JSON.stringify({ error: 'image_url or base64 required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Build vision message
    const imageContent: Record<string, unknown> = image_url
      ? { type: 'image_url', image_url: { url: image_url, detail: 'high' } }
      : {
          type: 'image_url',
          image_url: { url: `data:${mime_type};base64,${base64}`, detail: 'high' },
        };

    const { data: scanResult, latency_ms } = await callOpenAIJson<Record<string, unknown>>({
      messages: [
        { role: 'system', content: SYSTEM_PROMPT(language) },
        {
          role: 'user',
          content: [
            imageContent as unknown as { type: string },
            {
              type: 'text',
              text: language === 'kk'
                ? 'Суреттегі қалалық инфрақұрылымның қолжетімділігін талда.'
                : 'Проанализируй доступность городской инфраструктуры на фото.',
            },
          ] as unknown as string,
        },
      ],
      json_mode: true,
      max_tokens: 1500,
    });

    // Persist to ai_scans (service-role client so we bypass RLS)
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // Get calling user from JWT
    const authHeader = req.headers.get('Authorization') ?? '';
    const { data: { user } } = await createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    ).auth.getUser();

    const score = typeof scanResult.accessibility_score === 'number'
      ? scanResult.accessibility_score
      : null;

    await supabase.from('ai_scans').insert({
      user_id: user?.id ?? null,
      place_id: place_id ?? null,
      image_url: image_url ?? null,
      result: scanResult,
      score,
      status: scanResult.accessibility_status ?? null,
      model: MODEL,
      latency_ms,
    });

    return new Response(
      JSON.stringify({ ...scanResult, latency_ms }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('ai-scan error:', err);
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
