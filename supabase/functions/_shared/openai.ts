// Shared Anthropic helper for all Qala Dosty edge functions.
// Drop-in replacement for the previous OpenAI helper – same exports.
import Anthropic from 'https://esm.sh/@anthropic-ai/sdk@0.26.1';

export const MODEL = 'claude-haiku-4-5';

let _client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!_client) {
    _client = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY')! });
  }
  return _client;
}

// Accepts OpenAI-style messages and converts them to Anthropic format.
// System messages are extracted into the top-level `system` param.
// Image content (type: 'image_url') is converted to Anthropic source blocks.
function convertMessages(messages: { role: string; content: unknown }[]): {
  system: string;
  msgs: { role: 'user' | 'assistant'; content: unknown }[];
} {
  let system = '';
  const msgs: { role: 'user' | 'assistant'; content: unknown }[] = [];

  for (const msg of messages) {
    if (msg.role === 'system') {
      system += (system ? '\n\n' : '') + (msg.content as string);
      continue;
    }

    if (typeof msg.content === 'string') {
      msgs.push({ role: msg.role as 'user' | 'assistant', content: msg.content });
      continue;
    }

    // Array content – convert image_url blocks to Anthropic image blocks
    const parts = msg.content as { type: string; [k: string]: unknown }[];
    const converted = parts.map((part) => {
      if (part.type !== 'image_url') return part;

      const url = (part.image_url as { url: string }).url;
      if (url.startsWith('data:')) {
        const [header, data] = url.split(',');
        const mediaType = header.replace('data:', '').replace(';base64', '');
        return {
          type: 'image',
          source: { type: 'base64', media_type: mediaType, data },
        };
      }
      return {
        type: 'image',
        source: { type: 'url', url },
      };
    });

    msgs.push({ role: msg.role as 'user' | 'assistant', content: converted });
  }

  return { system, msgs };
}

export interface CallOptions {
  messages: { role: string; content: unknown }[];
  json_mode?: boolean;
  max_tokens?: number;
  retries?: number;
}

export interface CallResult {
  content: string;
  latency_ms: number;
}

/** Call Anthropic with 30-second timeout and one automatic retry on failure. */
export async function callOpenAI(opts: CallOptions): Promise<CallResult> {
  const { messages, json_mode = false, max_tokens = 2048, retries = 1 } = opts;
  const client = getClient();
  const { system, msgs } = convertMessages(messages);

  // For JSON mode use assistant prefill so the model starts its reply with '{'
  const finalMsgs = json_mode
    ? [...msgs, { role: 'assistant' as const, content: '{' }]
    : msgs;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const start = Date.now();
    try {
      const res = await Promise.race([
        client.messages.create({
          model: MODEL,
          max_tokens,
          ...(system ? { system } : {}),
          messages: finalMsgs as Anthropic.MessageParam[],
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Anthropic timeout after 30s')), 30_000)
        ),
      ]) as Anthropic.Message;

      const block = res.content.find((b) => b.type === 'text') as Anthropic.TextBlock | undefined;
      let content = block?.text ?? '';
      // Restore the prefilled '{' that Anthropic strips from the response
      if (json_mode) content = '{' + content;

      return { content, latency_ms: Date.now() - start };
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  throw new Error('unreachable');
}

/** Parse JSON from model response – retries once if malformed. */
export async function callOpenAIJson<T>(
  opts: CallOptions
): Promise<{ data: T; latency_ms: number }> {
  const result = await callOpenAI({ ...opts, json_mode: true });
  try {
    return { data: JSON.parse(result.content) as T, latency_ms: result.latency_ms };
  } catch {
    const retry = await callOpenAI({ ...opts, json_mode: true });
    return { data: JSON.parse(retry.content) as T, latency_ms: result.latency_ms + retry.latency_ms };
  }
}
