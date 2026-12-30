import { FlaskConical, Globe2, RotateCcw, ShieldAlert, WandSparkles } from "lucide-react";
import { useState } from "react";
import { Badge, Btn, Card, SectionTitle, Textarea, Toggle } from "@/components/metro-ui";
import { errorMessage } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { compressContext, defaultContext, type ContextPolicy } from "@/lib/routing";

export function RoutingSettings() {
  const { data, update, testProvider } = useStore();
  const { t } = useI18n();
  const [tab, setTab] = useState<"context" | "endpoints">("context");
  const [showOriginals, setShowOriginals] = useState(false);
  const [probes, setProbes] = useState<Record<string, string>>({});
  const s = data.settings;
  const policy = s.contextPolicy ?? defaultContext;
  const preview = s.contextPreview ?? { original: "" };

  const probe = async (id: string) => {
    setProbes((current) => ({ ...current, [id]: "…" }));
    try {
      const result = await testProvider(id);
      setProbes((current) => ({
        ...current,
        [id]: result.ok
          ? `HTTP ${result.status} · ${result.latency} ms`
          : result.message || result.error || "error",
      }));
    } catch (cause) {
      setProbes((current) => ({ ...current, [id]: errorMessage(cause) }));
    }
  };

  const flags: { key: keyof ContextPolicy; en: string; pt: string; planned?: boolean }[] = [
    { key: "deduplicate", en: "Deduplication", pt: "Desduplicação" },
    { key: "whitespace", en: "Whitespace cleanup", pt: "Limpeza de espaços" },
    { key: "tables", en: "Table compaction", pt: "Compactação tabular" },
    { key: "memory", en: "Selective memory", pt: "Memória seletiva", planned: true },
    { key: "retrieval", en: "On-demand retrieval", pt: "Recuperação sob demanda", planned: true },
    {
      key: "cache",
      en: "Provider context cache",
      pt: "Cache de contexto do provedor",
      planned: true,
    },
  ];

  return (
    <section className="mt-6 border-t border-border pt-5">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Btn
          size="sm"
          variant={tab === "context" ? "primary" : "ghost"}
          onClick={() => setTab("context")}
        >
          <WandSparkles className="h-4 w-4" />
          {t("Context economy", "Economia de contexto")}
        </Btn>
        <Btn
          size="sm"
          variant={tab === "endpoints" ? "primary" : "ghost"}
          onClick={() => setTab("endpoints")}
        >
          <Globe2 className="h-4 w-4" />
          {t("Provider endpoints", "Endpoints dos provedores")}
        </Btn>
        <Badge tone="success">
          {t("Live server-side checks", "Verificações reais no servidor")}
        </Badge>
      </div>
      {tab === "context" ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {flags.map((flag) => (
              <div key={flag.key} className="flex flex-wrap items-center gap-2">
                <Toggle
                  checked={policy[flag.key]}
                  label={t(flag.en, flag.pt)}
                  onChange={(value) =>
                    update(
                      (d) => ({
                        ...d,
                        settings: {
                          ...d.settings,
                          contextPolicy: { ...policy, [flag.key]: value },
                          contextPreview: { original: preview.original },
                        },
                      }),
                      `Changed context policy ${flag.key}`,
                    )
                  }
                />
                {flag.planned && <Badge>{t("Policy preview", "Prévia de política")}</Badge>}
              </div>
            ))}
          </div>
          <SectionTitle>{t("Compression studio", "Estúdio de compressão")}</SectionTitle>
          <label className="block space-y-2 text-xs text-muted-foreground">
            {t("Original context", "Contexto original")}
            <Textarea
              aria-label={t("Original context", "Contexto original")}
              rows={7}
              value={preview.original}
              onChange={(e) =>
                update(
                  (d) => ({
                    ...d,
                    settings: { ...d.settings, contextPreview: { original: e.target.value } },
                  }),
                  "Edited context preview",
                )
              }
            />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn
              disabled={!preview.original.trim()}
              onClick={() =>
                update(
                  (d) => ({
                    ...d,
                    settings: {
                      ...d.settings,
                      contextPreview: {
                        original: preview.original,
                        result: compressContext(preview.original, policy),
                      },
                    },
                  }),
                  "Ran local context compression",
                )
              }
            >
              <FlaskConical className="h-4 w-4" />
              {t("Compare tokens", "Comparar tokens")}
            </Btn>
            <Btn
              variant="ghost"
              title={t("Clear context", "Limpar contexto")}
              aria-label={t("Clear context", "Limpar contexto")}
              onClick={() =>
                update(
                  (d) => ({ ...d, settings: { ...d.settings, contextPreview: { original: "" } } }),
                  "Cleared context preview",
                )
              }
            >
              <RotateCcw className="h-4 w-4" />
            </Btn>
          </div>
          {preview.result && (
            <div className="mt-4 space-y-3" aria-live="polite">
              <div className="flex flex-wrap gap-2">
                <Badge>
                  {t("Estimated tokens", "Tokens estimados")}: {preview.result.before} →{" "}
                  {preview.result.after}
                </Badge>
                <Badge tone="success">
                  {t("Saved", "Economia")}: {preview.result.saved}
                </Badge>
                <Badge>{t("Original retained", "Original preservado")}</Badge>
              </div>
              {preview.result.excluded && (
                <Badge tone="warning">
                  {t("Excluded: fenced code", "Excluído: bloco de código")}
                </Badge>
              )}
              <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/40 p-3 font-mono text-xs">
                {preview.result.text}
              </pre>
              {!!Object.keys(preview.result.originals).length && (
                <>
                  <Btn size="sm" variant="ghost" onClick={() => setShowOriginals(!showOriginals)}>
                    {t("Recover originals", "Recuperar originais")}
                  </Btn>
                  {showOriginals && (
                    <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-words text-xs">
                      {JSON.stringify(preview.result.originals, null, 2)}
                    </pre>
                  )}
                </>
              )}
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2 text-xs text-muted-foreground">
            {t("Exclusions", "Exclusões")}: <Badge>{t("Fenced code", "Blocos de código")}</Badge>
            <Badge tone="warning">
              {t("Semantic pruning · inactive", "Poda semântica · inativa")}
            </Badge>
            <Badge>
              {t(
                "Local algorithm · estimated token counts",
                "Algoritmo local · contagem estimada de tokens",
              )}
            </Badge>
          </div>
        </>
      ) : (
        <>
          <div className="mb-4 flex items-start gap-2 border-l-2 border-warning pl-3 text-xs text-warning">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            {t(
              "Provider keys are stored server-side and used only for direct requests to the configured base URL.",
              "As chaves ficam no servidor e são usadas apenas em requisições diretas à URL configurada.",
            )}
          </div>
          {data.providers.length === 0 ? (
            <Card className="text-sm text-muted-foreground">
              {t(
                "No providers registered yet. Add one in the Catalog to test its endpoint.",
                "Nenhum provedor cadastrado. Adicione um no Catálogo para testar o endpoint.",
              )}
            </Card>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {data.providers.map((provider) => {
                const value = probes[provider.id];
                return (
                  <Card key={provider.id} className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex-1 truncate font-medium">{provider.name}</span>
                      {value && (
                        <Badge
                          tone={
                            value === "…" ? "muted" : /^HTTP \d+/.test(value) ? "success" : "danger"
                          }
                        >
                          {value}
                        </Badge>
                      )}
                      <Btn size="sm" variant="ghost" onClick={() => void probe(provider.id)}>
                        <FlaskConical className="h-4 w-4" />
                        {t("Test", "Testar")}
                      </Btn>
                    </div>
                    <div className="truncate font-mono text-xs text-muted-foreground">
                      {provider.baseUrl || "—"}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
