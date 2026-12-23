import { config } from '../config.js';

export interface LlmMessage {
  role: 'system' | 'user';
  content: string;
}

export function getActiveLlmProvider(): 'gemini' | 'groq' | 'openrouter' | 'deterministic' {
  if (config.geminiApiKey) return 'gemini';
  if (config.groqApiKey) return 'groq';
  if (config.openrouterApiKey) return 'openrouter';
  return 'deterministic';
}

// Track temporarily rate-limited / unavailable Gemini models (model -> retryAfterTimestamp)
const modelCooldownUntil = new Map<string, number>();

function getGeminiCandidateModels(): string[] {
  const candidates = [
    config.geminiModel,
    'gemini-2.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-2.5-flash',
    'gemini-3-flash-preview',
  ];
  const seen = new Set<string>();
  const now = Date.now();
  return candidates.filter((m) => {
    if (!m || seen.has(m)) return false;
    seen.add(m);
    const cooldown = modelCooldownUntil.get(m) ?? 0;
    return now >= cooldown;
  });
}

export async function callLlm(
  messages: LlmMessage[],
  options: { maxTokens?: number; temperature?: number; timeoutMs?: number } = {}
): Promise<string | null> {
  const provider = getActiveLlmProvider();
  if (provider === 'deterministic') return null;

  const maxTokens = options.maxTokens ?? 220;
  const temperature = options.temperature ?? 0.2;
  const timeoutMs = options.timeoutMs ?? 6000;

  if (provider === 'gemini') {
    const systemMsg = messages.find((m) => m.role === 'system')?.content || '';
    const userText = messages
      .filter((m) => m.role === 'user')
      .map((m) => m.content)
      .join('\n\n');

    const models = getGeminiCandidateModels();
    for (const model of models) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;

        const supportsThinkingBudget = model.includes('2.5') || model.includes('3.1');
        const res = await fetch(url, {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(systemMsg ? { systemInstruction: { parts: [{ text: systemMsg }] } } : {}),
            contents: [{ role: 'user', parts: [{ text: userText }] }],
            generationConfig: {
              maxOutputTokens: supportsThinkingBudget ? maxTokens : Math.max(maxTokens, 400),
              temperature,
              ...(supportsThinkingBudget ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
            },
          }),
        });

        if (res.status === 429 || res.status === 404) {
          // Put this specific model on cooldown and immediately try next model
          modelCooldownUntil.set(model, Date.now() + (res.status === 404 ? 3_600_000 : 120_000));
          continue;
        }
        if (!res.ok) continue;

        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return text;
      } catch {
        // Try next candidate or return null
      } finally {
        clearTimeout(timer);
      }
    }
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const endpoint =
      provider === 'groq'
        ? 'https://api.groq.com/openai/v1/chat/completions'
        : 'https://openrouter.ai/api/v1/chat/completions';
    const apiKey = provider === 'groq' ? config.groqApiKey : config.openrouterApiKey;
    const model = provider === 'groq' ? config.groqModel : config.openrouterModel;

    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: maxTokens,
        temperature,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
