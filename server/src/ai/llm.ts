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

export async function callLlm(
  messages: LlmMessage[],
  options: { maxTokens?: number; temperature?: number; timeoutMs?: number } = {}
): Promise<string | null> {
  const provider = getActiveLlmProvider();
  if (provider === 'deterministic') return null;

  const maxTokens = options.maxTokens ?? 220;
  const temperature = options.temperature ?? 0.2;
  const timeoutMs = options.timeoutMs ?? 6000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (provider === 'gemini') {
      const systemMsg = messages.find((m) => m.role === 'system')?.content || '';
      const userText = messages
        .filter((m) => m.role === 'user')
        .map((m) => m.content)
        .join('\n\n');

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        config.geminiModel
      )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;

      const res = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(systemMsg ? { systemInstruction: { parts: [{ text: systemMsg }] } } : {}),
          contents: [{ role: 'user', parts: [{ text: userText }] }],
          generationConfig: {
            maxOutputTokens: maxTokens,
            temperature,
            ...(config.geminiModel.includes('2.5') ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
          },
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    }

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
