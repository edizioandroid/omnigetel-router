/**
 * Local, deterministic routing helpers. These are real algorithms executed in the
 * browser — they do not fabricate provider responses, network results or metrics.
 */
export type ContextPolicy = {
  deduplicate: boolean;
  whitespace: boolean;
  tables: boolean;
  memory: boolean;
  retrieval: boolean;
  cache: boolean;
};
export const defaultContext: ContextPolicy = {
  deduplicate: true,
  whitespace: true,
  tables: false,
  memory: true,
  retrieval: true,
  cache: false,
};

/**
 * Lossy context compaction preview. `originals` keeps recoverable copies of every
 * replaced block so the operation is reversible and never silently drops content.
 */
export function compressContext(original: string, policy: ContextPolicy) {
  // Fenced code and whitespace-sensitive content are deliberately excluded.
  const excluded = /```|~~~/.test(original);
  let text = original;
  const originals: Record<string, string> = {};
  if (!excluded && policy.whitespace)
    text = text.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n");
  if (!excluded && policy.tables) {
    text = text.replace(/(?:^\|[^\n]+\|\n?){2,}/gm, (table) => {
      const id = `TABLE_${Object.keys(originals).length + 1}`;
      const rows = table
        .trim()
        .split("\n")
        .map((row) =>
          row
            .slice(1, -1)
            .split("|")
            .map((cell) => cell.trim()),
        );
      originals[id] = table;
      const compact = JSON.stringify(rows);
      return compact.length < table.length ? compact : table;
    });
  }
  if (!excluded && policy.deduplicate) {
    const seen = new Map<string, string>();
    text = text
      .split("\n\n")
      .map((paragraph) => {
        if (paragraph.length < 100) return paragraph;
        const existing = seen.get(paragraph);
        if (existing) return `[REF:${existing}]`;
        const id = `CONTEXT_${seen.size + 1}`;
        seen.set(paragraph, id);
        originals[id] = paragraph;
        return paragraph;
      })
      .join("\n\n");
  }
  const before = Math.ceil(original.length / 4);
  const after = Math.ceil(text.length / 4);
  return { text, originals, before, after, saved: Math.max(0, before - after), excluded };
}

/**
 * Modern model context window estimation.
 * Accurately recognizes modern frontier models (Gemini, Claude, DeepSeek, GPT-4o, Llama 3)
 * so they don't fall back to archaic 8k limits just because they contain words like 'flash' or 'mini'.
 */
export function guessContext(name: string): number {
  const n = name.toLowerCase();

  // 1. Google Gemini (1M - 2M tokens)
  if (/gemini-(?:1\.5|2\.0|2\.5)/.test(n) || /gemini.*(?:flash|pro)/.test(n)) {
    return 1000000;
  }

  // 2. Claude 3 / 3.5 / 3.7 (200k tokens)
  if (/claude-(?:3|3\.5|3\.7|sonnet|haiku|opus)/.test(n)) {
    return 200000;
  }

  // 3. DeepSeek: V3, R1, V4, chat, coder, reasoner, v4-flash, etc. (128,000 tokens)
  if (/deepseek/.test(n)) {
    return 128000;
  }

  // 4. OpenAI GPT-4o, GPT-4o-mini, o1, o3, o3-mini (128,000 tokens)
  if (/gpt-4o|o1|o3|chatgpt-4o/.test(n)) {
    return 128000;
  }

  // 5. Qwen 2.5 (128,000 tokens)
  if (/qwen-?2\.5|qwen-?max|qwen-?plus|qwq/.test(n)) {
    return 128000;
  }

  // 6. Llama 3.1, 3.2, 3.3 (128,000 tokens, even 8b / 1b / 3b / 70b)
  if (/llama-?3\.[123]/.test(n)) {
    return 128000;
  }

  // 7. Mistral Large / Codestral / Pixtral / Ministral (128,000 tokens)
  if (/mistral-large|codestral|pixtral|ministral|mistral-small-24/.test(n)) {
    return 128000;
  }

  // 8. Explicit context indicators in name (e.g. 1m, 128k, 64k, 32k, 16k, 8k)
  if (/1m|1000k/.test(n)) return 1000000;
  if (/200k/.test(n)) return 200000;
  if (/128k/.test(n)) return 128000;
  if (/64k/.test(n)) return 64000;
  if (/32k/.test(n)) return 32000;
  if (/16k/.test(n)) return 16000;
  if (/8k/.test(n)) return 8192;
  if (/4k/.test(n)) return 4096;

  // 9. Legacy models with strict small context (Llama 2, GPT-3.5 4k/8k, Vicuna)
  if (/llama-?2|gpt-3\.5-turbo-0613|vicuna/.test(n)) {
    return 8192;
  }

  // Standard modern default is 128,000 tokens
  return 128000;
}
