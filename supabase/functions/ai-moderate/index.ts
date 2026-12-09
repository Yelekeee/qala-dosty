// AI Moderation helper edge function.
// Input:  { place_id }
// Output: { recommendation, reasons, duplicate_ids }

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { callOpenAIJson } from '../_shared/openai.ts';

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { place_id } = await req.json() as { place_id: string };

    const serviceClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // Fetch the place
    const { data: place, error: placeErr } = await serviceClient
      .from('places')
      .select('*')
      .eq('id', place_id)
      .maybeSingle();

    if (placeErr || !place) {
      return new Response(JSON.stringify({ error: 'Place not found' }), {
        status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check duplicates: same name within 30 m (~0.0003 degrees)
    const latDelta = 0.0003;
    const lngDelta = 0.0003;
    const { data: nearbyPlaces } = await serviceClient
      .from('places')
      .select('id, name, address, status')
      .neq('id', place_id)
      .gte('latitude', (place.latitude ?? 0) - latDelta)
      .lte('latitude', (place.latitude ?? 0) + latDelta)
      .gte('longitude', (place.longitude ?? 0) - lngDelta)
      .lte('longitude', (place.longitude ?? 0) + lngDelta);

    const duplicateCandidates = (nearbyPlaces ?? []).filter(
      (p) =>
        p.name?.toLowerCase() === place.name?.toLowerCase() ||
        (p.status === 'approved' && true) // any approved within 30m is worth flagging
    );

    // Build prompt
    const prompt = `
You are a content moderator for an urban accessibility map of Almaty, Kazakhstan.
Review this submitted place and return a JSON moderation decision.

Place details:
- Name: ${place.name}
- Category: ${place.category}
- Address: ${place.address}
- Description: ${place.description ?? 'none'}
- Accessibility status: ${place.accessibility_status ?? 'not set'}

Nearby existing places (within 30m):
${duplicateCandidates.map((p) => `  • ${p.name} (${p.status})`).join('\n') || '  none'}

Check:
1. Is this a likely duplicate of an existing place?
2. Does the category match what the place name suggests?
3. Is there any spam, offensive language, or completely wrong information?

Return JSON:
{
  "recommendation": "approve" | "reject" | "check",
  "reasons": ["reason 1", "reason 2"],
  "duplicate_ids": ["uuid", ...],
  "confidence": 0.0-1.0
}
`.trim();

    const { data: result } = await callOpenAIJson<{
      recommendation: 'approve' | 'reject' | 'check';
      reasons: string[];
      duplicate_ids: string[];
      confidence: number;
    }>({
      messages: [{ role: 'user', content: prompt }],
      json_mode: true,
      max_tokens: 400,
    });

    return new Response(
      JSON.stringify({
        recommendation: result.recommendation,
        reasons: result.reasons ?? [],
        duplicate_ids: result.duplicate_ids ?? [],
        confidence: result.confidence ?? 0.8,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('ai-moderate error:', err);
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
