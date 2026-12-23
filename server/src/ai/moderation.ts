import { callLlm } from './llm.js';

const BLOCKED_PATTERNS: RegExp[] = [
  /\b(fuck|fucking|fucker|shit|bitch|asshole|bastard|dick|pussy|cunt|whore|slut|retard|faggot|nigger|nigga)\b/i,
  /\b(kill\s+yourself|kys|go\s+die|i\s+will\s+kill|murder\s+you|rape)\b/i,
  /\b(madarchod|behenchod|bhosdike|chutiya|gandu|harami|lauda|randi|kamina|kutte)\b/i,
  /\b(scam\s+link|free\s+crypto|click\s+this\s+link|whatsapp\s*\+\d+)\b/i,
];

function normalizeForCheck(text: string): string {
  return text
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/[1!|]/g, 'i')
    .replace(/[3]/g, 'e')
    .replace(/[0]/g, 'o')
    .replace(/[5$]/g, 's')
    .replace(/[7]/g, 't')
    .replace(/[*._-]+/g, '');
}

export async function moderateChatMessage(
  text: string
): Promise<{ allowed: boolean; reason?: string }> {
  const trimmed = text.trim();
  if (!trimmed) {
    return { allowed: false, reason: 'Message cannot be empty' };
  }
  if (trimmed.length > 400) {
    return { allowed: false, reason: 'Message exceeds 400 character limit' };
  }

  const normalized = normalizeForCheck(trimmed);
  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(trimmed) || pattern.test(normalized)) {
      return {
        allowed: false,
        reason: 'Message blocked by AI moderation: abusive, hateful, or unsafe content detected.',
      };
    }
  }

  // Fast-path clean short cricket cheers (saves LLM credits on harmless messages like "hi", "go india!")
  if (trimmed.length <= 28 && /^[a-z0-9\s!.,?'#@\-🏏🔥👏❤️]+$/i.test(trimmed)) {
    return { allowed: true };
  }

  // Optional LLM moderation for subtle harassment or toxicity
  const verdict = await callLlm(
    [
      {
        role: 'system',
        content:
          'You moderate a live cricket fan chat. Reply ONLY with "ALLOW" or "BLOCK: <short reason>". Block hate speech, slurs, harassment, threats, sexual content, or spam. Allow normal cricket banter like "bumrah is fire", "what a shot", "bad umpiring", "aus are choking".',
      },
      { role: 'user', content: trimmed },
    ],
    { maxTokens: 40, temperature: 0, timeoutMs: 2500 }
  );

  if (verdict && verdict.toUpperCase().startsWith('BLOCK')) {
    const reason = verdict.replace(/^BLOCK\s*:?\s*/i, '').trim() || 'Abusive or inappropriate message';
    return { allowed: false, reason };
  }

  return { allowed: true };
}
