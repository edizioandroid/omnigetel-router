export type ProviderPreset = {
  name: string;
  prefix: string;
  kind: "apikey" | "free" | "oauth" | "search";
  baseUrl: string;
  officialUrl: string;
  imageUrl: string;
  bannerUrl: string;
  description: string;
};

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    name: "OpenAI",
    prefix: "oai",
    kind: "apikey",
    baseUrl: "https://api.openai.com/v1",
    officialUrl: "https://openai.com",
    imageUrl:
      "https://raw.githubusercontent.com/lobehub/lobe-icons/main/packages/static-png/dark/openai.png",
    bannerUrl: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=1200&q=80",
    description: "Criadora do GPT-4o, o1, o3-mini e ecossistema de APIs de fronteira.",
  },
  {
    name: "Anthropic",
    prefix: "ant",
    kind: "apikey",
    baseUrl: "https://api.anthropic.com/v1",
    officialUrl: "https://www.anthropic.com",
    imageUrl:
      "https://raw.githubusercontent.com/lobehub/lobe-icons/main/packages/static-png/dark/anthropic.png",
    bannerUrl: "https://images.unsplash.com/photo-1579783902614-a3fb3927b675?w=1200&q=80",
    description: "Desenvolvedora da família Claude 3.5 Sonnet, Haiku e Opus.",
  },
  {
    name: "DeepSeek",
    prefix: "deep",
    kind: "apikey",
    baseUrl: "https://api.deepseek.com/v1",
    officialUrl: "https://www.deepseek.com",
    imageUrl:
      "https://raw.githubusercontent.com/lobehub/lobe-icons/main/packages/static-png/dark/deepseek.png",
    bannerUrl: "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=1200&q=80",
    description: "Modelos abertos de altíssimo desempenho DeepSeek V3 e DeepSeek R1.",
  },
  {
    name: "Google Gemini",
    prefix: "gem",
    kind: "apikey",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    officialUrl: "https://ai.google.dev",
    imageUrl:
      "https://raw.githubusercontent.com/lobehub/lobe-icons/main/packages/static-png/dark/gemini.png",
    bannerUrl: "https://images.unsplash.com/photo-1579546929518-9e396f3cc809?w=1200&q=80",
    description: "Gemini 1.5 Pro, Flash e modelos multimodais de janela de 2M tokens.",
  },
  {
    name: "Groq",
    prefix: "groq",
    kind: "apikey",
    baseUrl: "https://api.groq.com/openai/v1",
    officialUrl: "https://groq.com",
    imageUrl:
      "https://raw.githubusercontent.com/lobehub/lobe-icons/main/packages/static-png/dark/groq.png",
    bannerUrl: "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=1200&q=80",
    description: "Inferência LPU ultra-rápida (500+ tokens/s) para Llama e Gemma.",
  },
  {
    name: "Mistral AI",
    prefix: "mist",
    kind: "apikey",
    baseUrl: "https://api.mistral.ai/v1",
    officialUrl: "https://mistral.ai",
    imageUrl:
      "https://raw.githubusercontent.com/lobehub/lobe-icons/main/packages/static-png/dark/mistral.png",
    bannerUrl: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&q=80",
    description: "Modelos europeus de alta eficiência: Mistral Large, Codestral e Pixtral.",
  },
  {
    name: "Together AI",
    prefix: "tog",
    kind: "apikey",
    baseUrl: "https://api.together.xyz/v1",
    officialUrl: "https://www.together.ai",
    imageUrl:
      "https://raw.githubusercontent.com/lobehub/lobe-icons/main/packages/static-png/dark/together.png",
    bannerUrl: "https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&q=80",
    description: "Plataforma em nuvem com centenas de modelos open source acelerados.",
  },
  {
    name: "OpenRouter",
    prefix: "or",
    kind: "apikey",
    baseUrl: "https://openrouter.ai/api/v1",
    officialUrl: "https://openrouter.ai",
    imageUrl:
      "https://raw.githubusercontent.com/lobehub/lobe-icons/main/packages/static-png/dark/openrouter.png",
    bannerUrl: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1200&q=80",
    description: "Gateway agregador global unificado para mais de 200 modelos de IA.",
  },
  {
    name: "Cohere",
    prefix: "coh",
    kind: "apikey",
    baseUrl: "https://api.cohere.com/v2",
    officialUrl: "https://cohere.com",
    imageUrl:
      "https://raw.githubusercontent.com/lobehub/lobe-icons/main/packages/static-png/dark/cohere.png",
    bannerUrl: "https://images.unsplash.com/photo-1534972195531-a756b1146f35?w=1200&q=80",
    description: "Modelos corporativos Command R+, Embed e Rerank para RAG de alta precisão.",
  },
  {
    name: "Perplexity",
    prefix: "pplx",
    kind: "search",
    baseUrl: "https://api.perplexity.ai",
    officialUrl: "https://www.perplexity.ai",
    imageUrl:
      "https://raw.githubusercontent.com/lobehub/lobe-icons/main/packages/static-png/dark/perplexity.png",
    bannerUrl: "https://images.unsplash.com/photo-1488590528505-98d2b5aba04b?w=1200&q=80",
    description: "Modelos Sonar com busca em tempo real na web integrada.",
  },
  {
    name: "xAI",
    prefix: "xai",
    kind: "apikey",
    baseUrl: "https://api.x.ai/v1",
    officialUrl: "https://x.ai",
    imageUrl:
      "https://raw.githubusercontent.com/lobehub/lobe-icons/main/packages/static-png/dark/xai.png",
    bannerUrl: "https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?w=1200&q=80",
    description: "Grok 2 e Grok Vision com raciocínio profundo e visão computacional.",
  },
  {
    name: "Ollama (Local)",
    prefix: "ol",
    kind: "free",
    baseUrl: "http://localhost:11434/v1",
    officialUrl: "https://ollama.com",
    imageUrl:
      "https://raw.githubusercontent.com/lobehub/lobe-icons/main/packages/static-png/dark/ollama.png",
    bannerUrl: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=1200&q=80",
    description: "Execução 100% local e privada de Llama, Qwen, DeepSeek e Gemma.",
  },
];

export function findPreset(query: string): ProviderPreset | undefined {
  if (!query) return undefined;
  const q = query.toLowerCase().trim();
  return PROVIDER_PRESETS.find(
    (p) =>
      p.name.toLowerCase() === q ||
      p.prefix.toLowerCase() === q ||
      p.name.toLowerCase().includes(q) ||
      q.includes(p.name.toLowerCase()),
  );
}
