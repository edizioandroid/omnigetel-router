import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Key,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wifi,
  X,
  Ban,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  Badge,
  Btn,
  Card,
  Empty,
  Input,
  Pills,
  Select,
  SectionTitle,
  Table,
  Td,
  Textarea,
  Th,
  Toggle,
} from "@/components/metro-ui";
import { errorMessage } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { maskKey, prefixedModelId, providerAbbrev } from "@/lib/prefix";
import { httpUrl, removeModels, setModelsHidden, visibleModels } from "@/lib/catalog";
import { guessContext } from "@/lib/routing";
import {
  uid,
  useStore,
  type Caps,
  type ComboType,
  type Model,
  type Provider,
  type ProviderKey,
} from "@/lib/store";
import type { ModelTestResult } from "@/lib/model-tests";

const guessCaps = (name: string): Caps => {
  const n = name.toLowerCase();
  return {
    vision: /vl|vision|4o|pixtral|gemini|claude/.test(n),
    ocr: /ocr|vl|pixtral/.test(n),
    search: /search|sonar/.test(n),
    tools: !/ocr/.test(n),
  };
};
const toModels = (p: Pick<Provider, "id" | "prefix">, names: string[]): Model[] =>
  names
    .map((n) => n.trim())
    .filter(Boolean)
    .map((name) => ({
      id: uid(),
      providerId: p.id,
      name,
      prefixedId: prefixedModelId(p.prefix, name),
      context: guessContext(name),
      caps: guessCaps(name),
      quarantined: false,
    }));

function computeAutoPrefix(val: string): string {
  const trimmed = val.trim();
  if (!trimmed) return "";

  // 1. Acrônimo para múltiplas palavras (ex: "Minha Empresa IA" -> "meia")
  const words = trimmed.split(/[\s\-_]+/).filter(Boolean);
  if (words.length >= 2) {
    const acronym = words
      .map((w) => w.replace(/[^a-zA-Z0-9]/g, "")[0] ?? "")
      .join("")
      .toLowerCase();
    if (acronym.length >= 2 && acronym.length <= 6) {
      return acronym;
    }
  }

  // 2. Palavra única: primeiros 4 a 5 caracteres limpos (ex: "Radoxai" -> "radox")
  const clean = trimmed.toLowerCase().replace(/[^a-z0-9]/g, "");
  return clean.slice(0, 5) || "cust";
}

function CreateProvider({
  onClose,
  provider,
}: {
  onClose: () => void;
  provider?: Provider | undefined;
}) {
  const { data, update } = useStore();
  const { t } = useI18n();
  const [name, setName] = useState(provider?.name ?? "");
  const [prefix, setPrefix] = useState(provider?.prefix ?? "");
  const [prefixEditedManually, setPrefixEditedManually] = useState(Boolean(provider?.prefix));
  const [kind, setKind] = useState<Provider["kind"]>(provider?.kind ?? "apikey");
  const [key, setKey] = useState(provider?.apiKey ?? "");
  const [keyLabel, setKeyLabel] = useState(t("Primary key", "Chave principal"));
  const [url, setUrl] = useState(provider?.baseUrl ?? "");
  const [imageUrl, setImageUrl] = useState(provider?.imageUrl ?? "");
  const [bannerUrl, setBannerUrl] = useState(provider?.bannerUrl ?? "");
  const [officialUrl, setOfficialUrl] = useState(provider?.officialUrl ?? "");
  const [manualName, setManualName] = useState("");
  const [manual, setManual] = useState<string[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);

  // Sigla efetiva: se prefix está vazio, calcula automaticamente com base no nome
  const effPrefix = prefix || computeAutoPrefix(name);

  const names = [...new Set(manual)].filter(
    (n) =>
      !data.models.some(
        (m) => m.providerId === provider?.id && m.name === n && !removed.includes(m.id),
      ),
  );
  const clash = data.providers.some((p) => p.prefix === effPrefix && p.id !== provider?.id);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!prefixEditedManually) {
      setPrefix(computeAutoPrefix(val));
    }
  };

  const handleNameBlur = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (!prefixEditedManually || !prefix.trim()) {
      setPrefix(computeAutoPrefix(trimmed));
    }
  };

  const save = () => {
    if (!name.trim() || !effPrefix) {
      toast.error(t("Provider name is required", "Nome do provedor é obrigatório"));
      return;
    }
    if (clash) {
      toast.error(t("This abbreviation is already used", "Esta sigla já está em uso"));
      return;
    }
    if ([url, imageUrl, bannerUrl, officialUrl].some((v) => v && !httpUrl(v))) {
      toast.error(t("Use a valid HTTP or HTTPS URL", "Use uma URL HTTP ou HTTPS válida"));
      return;
    }

    const existingKeys: ProviderKey[] =
      provider?.apiKeys && provider.apiKeys.length > 0
        ? provider.apiKeys
        : key.trim()
          ? [
              {
                id: uid(),
                label: keyLabel || t("Primary key", "Chave principal"),
                key: key.trim(),
                active: true,
                createdAt: Date.now(),
              },
            ]
          : [];

    const p: Provider = {
      ...provider,
      imageUrl,
      bannerUrl,
      officialUrl,
      id: provider?.id ?? effPrefix,
      name: name.trim(),
      prefix: effPrefix,
      kind,
      apiKey: key,
      apiKeys: existingKeys,
      baseUrl: url,
      status: provider?.status ?? "active",
    };
    update(
      (d) => ({
        ...removeModels(d, removed),
        providers: provider ? d.providers.map((x) => (x.id === p.id ? p : x)) : [...d.providers, p],
        models: [
          ...d.models
            .filter((m) => !removed.includes(m.id))
            .map((m) =>
              provider && m.providerId === p.id
                ? { ...m, prefixedId: prefixedModelId(p.prefix, m.name) }
                : m,
            ),
          ...toModels(p, names),
        ],
        combos: removeModels(d, removed).combos.map((c) => ({
          ...c,
          models: c.models.map((id) => {
            const m = d.models.find((m) => m.prefixedId === id && m.providerId === p.id);
            return m ? prefixedModelId(p.prefix, m.name) : id;
          }),
        })),
      }),
      `Created provider ${p.name} (${p.prefix})`,
    );
    toast.success(t(`${p.name} saved successfully`, `${p.name} salvo com sucesso`));
    onClose();
  };
  return (
    <motion.div
      initial={{ opacity: 0, rotateX: -30, y: -20 }}
      animate={{ opacity: 1, rotateX: 0, y: 0 }}
      exit={{ opacity: 0, rotateX: -30, y: -20 }}
      style={{ transformOrigin: "top" }}
    >
      <Card className="mb-5 space-y-4 border-primary/40 shadow-xl">
        <div className="flex items-center justify-between border-b border-border/60 pb-2">
          <div className="font-semibold text-base flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <span>
              {provider?.fixed
                ? t(
                    "Fixed provider — add your API key",
                    "Provedor fixo — adicione sua chave de API",
                  )
                : provider
                  ? t("Edit provider", "Editar provedor")
                  : t("Create custom provider", "Cadastrar provedor")}
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label="close"
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {provider?.fixed && (
          <p className="rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-muted-foreground">
            {t(
              "This provider is part of the fixed catalog. Its name, endpoint, logo, website and models cannot be changed or deleted; add only your own API key. You can hide it from combos on the provider card.",
              "Este provedor faz parte do catálogo fixo. Nome, endpoint, logo, site e modelos não podem ser alterados nem excluídos; adicione apenas sua chave de API. Você pode ocultá-lo dos combos no cartão do provedor.",
            )}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-[1fr_150px]">
          <label className="space-y-1 text-xs text-muted-foreground">
            {t("Provider name", "Nome do provedor")}
            <Input
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              onBlur={handleNameBlur}
              placeholder="DeepSeek, OpenAI, Groq, My AI…"
              disabled={provider?.fixed}
              autoFocus={!provider?.fixed}
            />
          </label>
          <div className="space-y-1 text-xs text-muted-foreground">
            <div className="flex items-center justify-between">
              <span>{t("Abbreviation", "Sigla")}</span>
              {prefixEditedManually && (
                <button
                  type="button"
                  onClick={() => {
                    setPrefixEditedManually(false);
                    setPrefix(computeAutoPrefix(name));
                    toast.info(
                      t("Abbreviation reset to automatic", "Sigla redefinida para automática"),
                    );
                  }}
                  className="text-[10px] text-primary hover:underline"
                >
                  {t("Auto", "Recalcular")}
                </button>
              )}
            </div>
            <Input
              value={effPrefix}
              onChange={(e) => {
                setPrefixEditedManually(true);
                setPrefix(
                  e.target.value
                    .toLowerCase()
                    .replace(/[^a-z0-9]/g, "")
                    .slice(0, 8),
                );
              }}
              className="font-mono"
              disabled={provider?.fixed}
              placeholder="e.g. oai, deep"
            />
          </div>
        </div>
        {clash && (
          <p className="text-xs text-destructive">
            {t("Abbreviation already in use — edit it.", "Sigla já em uso — edite-a.")}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs text-muted-foreground">
            {t("Primary API Key", "Chave de API Principal")}
            <Input
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="sk-…"
              type="password"
            />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            {t("Base API URL", "URL Base da API")}
            <Input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://api.example.com/v1"
              disabled={provider?.fixed}
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs text-muted-foreground">
            {t("Company Logo / Icon URL", "URL do Logo / Ícone")}
            <div className="flex gap-2">
              <Input
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://…/logo.png"
                disabled={provider?.fixed}
              />
              {imageUrl && httpUrl(imageUrl) && (
                <div className="h-10 w-10 shrink-0 rounded-xl border border-border bg-card p-1 flex items-center justify-center">
                  <img
                    src={imageUrl}
                    alt="preview"
                    className="h-full w-full object-contain"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                </div>
              )}
            </div>
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            {t("Company Banner / Image URL", "URL da Imagem / Banner da Empresa")}
            <div className="flex gap-2">
              <Input
                value={bannerUrl}
                onChange={(e) => setBannerUrl(e.target.value)}
                placeholder="https://…/banner.jpg"
                disabled={provider?.fixed}
              />
              {bannerUrl && httpUrl(bannerUrl) && (
                <div className="h-10 w-14 shrink-0 rounded-xl border border-border bg-card overflow-hidden">
                  <img
                    src={bannerUrl}
                    alt="banner preview"
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                </div>
              )}
            </div>
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            {t("Official Website URL", "URL do Site Oficial")}
            <Input
              value={officialUrl}
              onChange={(e) => setOfficialUrl(e.target.value)}
              placeholder="https://company.com"
              disabled={provider?.fixed}
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="success">
            {t(
              "Models can be pulled automatically from the live /models endpoint after saving",
              "Modelos podem ser puxados automaticamente pelo endpoint /models após salvar",
            )}
          </Badge>
        </div>

        {!provider?.fixed && (
          <div className="space-y-3">
            <SectionTitle>{t("Add models", "Adicionar modelos")}</SectionTitle>
            <div className="flex gap-2">
              <Input
                aria-label={t("Manual model", "Modelo manual")}
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder={t("Manual model name", "Nome do modelo manual")}
              />
              <Btn
                variant="ghost"
                disabled={!manualName.trim()}
                onClick={() => {
                  setManual((v) => [...v, manualName.trim()]);
                  setManualName("");
                }}
              >
                <Plus className="h-4 w-4" />
              </Btn>
            </div>
            {manual.map((n) => (
              <div key={n} className="flex items-center gap-2 text-xs">
                <span className="flex-1">{prefixedModelId(effPrefix, n)}</span>
                <Btn
                  size="sm"
                  variant="ghost"
                  aria-label={t(`Remove ${n}`, `Remover ${n}`)}
                  onClick={() => setManual((v) => v.filter((x) => x !== n))}
                >
                  <X className="h-4 w-4" />
                </Btn>
              </div>
            ))}
          </div>
        )}
        {provider && !provider.fixed && (
          <div className="space-y-3">
            <SectionTitle>{t("Existing models", "Modelos existentes")}</SectionTitle>
            <div className="max-h-48 space-y-2 overflow-y-auto">
              {data.models
                .filter((m) => m.providerId === provider.id && !removed.includes(m.id))
                .map((m) => (
                  <div key={m.id} className="flex items-center gap-2 text-xs">
                    <span className="flex-1 break-all font-mono">{m.prefixedId}</span>
                    <Btn
                      size="sm"
                      variant="ghost"
                      aria-label={t(`Remove ${m.name}`, `Remover ${m.name}`)}
                      onClick={() => setRemoved((v) => [...v, m.id])}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Btn>
                  </div>
                ))}
            </div>
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Btn variant="ghost" onClick={onClose}>
            {t("Cancel", "Cancelar")}
          </Btn>
          <Btn onClick={save}>
            <Check className="h-4 w-4" />
            {t("Save provider", "Salvar provedor")}
          </Btn>
        </div>
      </Card>
    </motion.div>
  );
}

function OfficialSite({
  provider,
  className,
}: {
  provider?: Provider | undefined;
  className?: string;
}) {
  const { t } = useI18n();
  const url = httpUrl(provider?.officialUrl ?? "");
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={t("Visit official website in new tab", "Visitar site oficial em nova aba")}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-semibold bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 hover:border-primary/40 transition-all active:scale-95 shadow-sm",
        className,
      )}
      onClick={(e) => e.stopPropagation()}
    >
      <Globe className="h-3.5 w-3.5" />
      <span>{t("Official site", "Ver site")}</span>
      <ExternalLink className="h-3 w-3 opacity-70" />
    </a>
  );
}

function ImportModels({ provider, onClose }: { provider: Provider; onClose: () => void }) {
  const { data, update, discoverProvider } = useStore();
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [names, setNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Keep the latest model list available to the async discovery callback without
  // retriggering the request on every unrelated store update.
  const modelsRef = useRef(data.models);
  useEffect(() => {
    modelsRef.current = data.models;
  }, [data.models]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void discoverProvider(provider.id)
      .then((found) => {
        if (!active) return;
        setNames(
          found.filter(
            (n) => !modelsRef.current.some((m) => m.providerId === provider.id && m.name === n),
          ),
        );
        setPicked([]);
      })
      .catch((cause) => {
        if (!active) return;
        setError(errorMessage(cause));
        setNames([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [provider.id, attempt, discoverProvider]);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98, y: -10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98, y: -10 }}
      className="mb-4"
    >
      <Card className="space-y-4 border-primary/50 shadow-2xl bg-card/95 backdrop-blur-md p-5 ring-1 ring-primary/20">
        <div className="flex items-center justify-between border-b border-border/60 pb-3">
          <div className="flex items-center gap-2.5">
            <Download className="h-5 w-5 text-primary" />
            <div>
              <h3 className="font-semibold text-base">
                {t(`Pull models from ${provider.name}`, `Puxar modelos de ${provider.name}`)}
              </h3>
              <p className="text-xs text-muted-foreground font-mono">
                {provider.baseUrl || "https://..."} &bull; /models
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone="success">
              {t("Live /models endpoint", "Endpoint /models em tempo real")}
            </Badge>
            <Btn
              variant="ghost"
              size="sm"
              aria-label={t("Close import", "Fechar importação")}
              onClick={onClose}
            >
              <X className="h-4 w-4" />
            </Btn>
          </div>
        </div>

        {loading && (
          <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
            <LoaderCircle className="h-4 w-4 animate-spin text-primary" />
            {t(
              "Discovering provider models…",
              "Buscando modelos do provedor via endpoint /models…",
            )}
          </div>
        )}

        {error && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="flex-1">{error}</span>
            <Btn size="sm" variant="ghost" onClick={() => setAttempt((n) => n + 1)}>
              {t("Retry", "Tentar novamente")}
            </Btn>
          </div>
        )}

        {!loading && !error && names.length === 0 && (
          <div className="py-4 text-center text-xs text-muted-foreground">
            {t(
              "No new models found or all models are already added.",
              "Nenhum modelo novo encontrado ou todos já foram adicionados.",
            )}
          </div>
        )}

        {names.length > 0 && (
          <>
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  aria-label={t("Search discovered models", "Buscar modelos encontrados")}
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={t("Filter models…", "Filtrar modelos…")}
                  className="pl-9"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer shrink-0 select-none">
                <input
                  type="checkbox"
                  className="rounded border-border text-primary focus:ring-primary"
                  checked={names.length > 0 && names.every((n) => picked.includes(n))}
                  onChange={(e) => setPicked(e.target.checked ? names : [])}
                />
                {t("Select all", "Selecionar todos")} ({names.length})
              </label>
            </div>

            <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-lg border border-border/60 bg-muted/20 p-2.5">
              {names
                .filter((n) => n.toLowerCase().includes(q.toLowerCase()))
                .map((n) => {
                  const isChecked = picked.includes(n);
                  return (
                    <label
                      key={n}
                      className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-xs transition-colors cursor-pointer select-none ${
                        isChecked
                          ? "bg-primary/10 text-foreground font-medium"
                          : "hover:bg-muted/40 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="rounded border-border text-primary focus:ring-primary"
                        checked={isChecked}
                        onChange={(e) =>
                          setPicked((v) =>
                            e.target.checked ? [...v, n] : v.filter((x) => x !== n),
                          )
                        }
                      />
                      <span className="font-mono">{prefixedModelId(provider.prefix, n)}</span>
                    </label>
                  );
                })}
            </div>
          </>
        )}

        <div className="flex items-center justify-between border-t border-border/60 pt-3">
          <Btn variant="ghost" size="sm" onClick={onClose}>
            {t("Cancel", "Cancelar")}
          </Btn>
          <Btn
            size="sm"
            disabled={!picked.length}
            onClick={() => {
              update(
                (d) => ({ ...d, models: [...d.models, ...toModels(provider, picked)] }),
                `Imported ${picked.length} models from ${provider.name} /models`,
              );
              toast.success(
                t(
                  `Imported ${picked.length} models from ${provider.name}`,
                  `${picked.length} modelos importados de ${provider.name}`,
                ),
              );
              onClose();
            }}
          >
            <Download className="h-4 w-4" />
            {t("Import selected", "Importar selecionados")} ({picked.length})
          </Btn>
        </div>
      </Card>
    </motion.div>
  );
}

function AddManualModel({
  defaultProviderId,
  onClose,
}: {
  defaultProviderId?: string | undefined;
  onClose: () => void;
}) {
  const { data, update } = useStore();
  const { t } = useI18n();

  const [providerId, setProviderId] = useState(defaultProviderId || data.providers[0]?.id || "");
  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [modelName, setModelName] = useState("");
  const [bulkText, setBulkText] = useState("");
  const [context, setContext] = useState<number>(128000);
  const [caps, setCaps] = useState<Caps>({
    vision: false,
    ocr: false,
    search: false,
    tools: true,
  });

  const selectedProvider = data.providers.find((p) => p.id === providerId);

  const handleModelNameChange = (val: string) => {
    setModelName(val);
    if (val.trim()) {
      setContext(guessContext(val));
      setCaps(guessCaps(val));
    }
  };

  const effPrefix = selectedProvider?.prefix || "custom";
  const prefixedPreview = modelName.trim()
    ? prefixedModelId(effPrefix, modelName.trim())
    : `${effPrefix}-<model-name>`;

  const save = () => {
    if (!selectedProvider) {
      toast.error(t("Select a provider first", "Selecione um provedor primeiro"));
      return;
    }

    if (mode === "single") {
      const cleanName = modelName.trim();
      if (!cleanName) {
        toast.error(t("Enter model name", "Informe o nome do modelo"));
        return;
      }

      const exists = data.models.some(
        (m) => m.providerId === selectedProvider.id && m.name === cleanName,
      );
      if (exists) {
        toast.error(
          t(
            "This model is already registered for this provider",
            "Este modelo já está cadastrado para este provedor",
          ),
        );
        return;
      }

      const newModel: Model = {
        id: uid(),
        providerId: selectedProvider.id,
        name: cleanName,
        prefixedId: prefixedModelId(selectedProvider.prefix, cleanName),
        context,
        caps,
        quarantined: false,
      };

      update(
        (d) => ({ ...d, models: [...d.models, newModel] }),
        `Added manual model ${newModel.prefixedId} to ${selectedProvider.name}`,
      );
      toast.success(
        t(
          `Model ${newModel.prefixedId} added successfully`,
          `Modelo ${newModel.prefixedId} adicionado com sucesso!`,
        ),
      );
      onClose();
    } else {
      const lines = bulkText
        .split(/[\r\n,]+/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (!lines.length) {
        toast.error(t("Enter at least one model name", "Cole pelo menos um nome de modelo"));
        return;
      }

      const existingNames = new Set(
        data.models.filter((m) => m.providerId === selectedProvider.id).map((m) => m.name),
      );

      const toAdd = lines.filter((n) => !existingNames.has(n));
      if (!toAdd.length) {
        toast.error(
          t(
            "All specified models are already registered",
            "Todos os modelos informados já estão cadastrados",
          ),
        );
        return;
      }

      const newModels: Model[] = toAdd.map((name) => ({
        id: uid(),
        providerId: selectedProvider.id,
        name,
        prefixedId: prefixedModelId(selectedProvider.prefix, name),
        context: guessContext(name),
        caps: guessCaps(name),
        quarantined: false,
      }));

      update(
        (d) => ({ ...d, models: [...d.models, ...newModels] }),
        `Added ${newModels.length} manual models to ${selectedProvider.name}`,
      );
      toast.success(
        t(
          `Added ${newModels.length} models to ${selectedProvider.name}`,
          `${newModels.length} modelos adicionados a ${selectedProvider.name}!`,
        ),
      );
      onClose();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98, y: -10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98, y: -10 }}
      className="mb-5"
    >
      <Card className="space-y-4 border-primary/50 shadow-2xl bg-card/95 backdrop-blur-md p-5 ring-1 ring-primary/20">
        <div className="flex items-center justify-between border-b border-border/60 pb-3">
          <div className="flex items-center gap-2.5">
            <Plus className="h-5 w-5 text-primary" />
            <div>
              <h3 className="font-semibold text-base">
                {t("Add Models Manually", "Adicionar Modelo(s) Manualmente")}
                {selectedProvider ? ` · ${selectedProvider.name}` : ""}
              </h3>
              <p className="text-xs text-muted-foreground">
                {t(
                  "For providers like NVIDIA, custom endpoints or local models without /models discovery",
                  "Para provedores como NVIDIA, endpoints customizados ou modelos locais sem descoberta automática /models",
                )}
              </p>
            </div>
          </div>
          <Btn variant="ghost" size="sm" aria-label="close" onClick={onClose}>
            <X className="h-4 w-4" />
          </Btn>
        </div>

        {/* Seleção do Provedor (se não estiver travado por defaultProviderId) */}
        {!defaultProviderId && (
          <label className="space-y-1 text-xs text-muted-foreground block">
            <span>{t("Target Provider", "Provedor de Destino")}</span>
            <select
              value={providerId}
              onChange={(e) => setProviderId(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus:ring-1 focus:ring-primary cursor-pointer"
            >
              {data.providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.prefix})
                </option>
              ))}
            </select>
          </label>
        )}

        {/* Alternância de Modo: Único ou Lote */}
        <div className="flex gap-2 border-b border-border/40 pb-2">
          <Btn
            size="sm"
            variant={mode === "single" ? "primary" : "ghost"}
            onClick={() => setMode("single")}
          >
            {t("Single Model", "Modelo Único")}
          </Btn>
          <Btn
            size="sm"
            variant={mode === "bulk" ? "primary" : "ghost"}
            onClick={() => setMode("bulk")}
          >
            {t("Bulk Import (Multiple)", "Em Lote (Vários Modelos)")}
          </Btn>
        </div>

        {mode === "single" ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
              <label className="space-y-1 text-xs text-muted-foreground">
                <span>{t("Model Name / ID", "Nome / ID do Modelo")}</span>
                <Input
                  value={modelName}
                  onChange={(e) => handleModelNameChange(e.target.value)}
                  placeholder="ex: meta/llama-3.3-70b-instruct, deepseek-ai/deepseek-r1"
                  autoFocus
                />
              </label>

              <label className="space-y-1 text-xs text-muted-foreground">
                <span>{t("Context Window", "Janela de Contexto")}</span>
                <select
                  value={context}
                  onChange={(e) => setContext(Number(e.target.value))}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground font-mono focus:ring-1 focus:ring-primary cursor-pointer"
                >
                  <option value={4096}>4K (4.096)</option>
                  <option value={8192}>8K (8.192)</option>
                  <option value={16384}>16K (16.384)</option>
                  <option value={32768}>32K (32.768)</option>
                  <option value={64000}>64K (64.000)</option>
                  <option value={128000}>128K (128.000)</option>
                  <option value={200000}>200K (200.000)</option>
                  <option value={1000000}>1M (1.000.000)</option>
                  <option value={2000000}>2M (2.000.000)</option>
                </select>
              </label>
            </div>

            {/* Pré-visualização do ID roteado */}
            <div className="flex items-center gap-2 rounded-xl bg-muted/40 p-2.5 text-xs text-muted-foreground font-mono">
              <span className="text-[11px] font-sans font-medium uppercase text-foreground">
                {t("Gateway routed ID:", "ID roteado no gateway:")}
              </span>
              <span className="text-primary font-bold">{prefixedPreview}</span>
            </div>

            {/* Capacidades */}
            <div className="space-y-1 text-xs text-muted-foreground">
              <span>{t("Capabilities", "Capacidades")}</span>
              <div className="flex flex-wrap gap-4 pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={caps.vision}
                    onChange={(e) => setCaps({ ...caps, vision: e.target.checked })}
                    className="rounded border-border text-primary"
                  />
                  <span>{t("Vision", "Visão Multimodal")}</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={caps.tools}
                    onChange={(e) => setCaps({ ...caps, tools: e.target.checked })}
                    className="rounded border-border text-primary"
                  />
                  <span>{t("Tools / Functions", "Chamada de Funções (Tools)")}</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={caps.search}
                    onChange={(e) => setCaps({ ...caps, search: e.target.checked })}
                    className="rounded border-border text-primary"
                  />
                  <span>{t("Web Search", "Busca Web")}</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={caps.ocr}
                    onChange={(e) => setCaps({ ...caps, ocr: e.target.checked })}
                    className="rounded border-border text-primary"
                  />
                  <span>OCR</span>
                </label>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <label className="space-y-1 text-xs text-muted-foreground block">
              <span>
                {t(
                  "Model names (one per line or comma-separated)",
                  "Nomes dos modelos (um por linha ou separados por vírgula)",
                )}
              </span>
              <Textarea
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                rows={5}
                className="w-full text-xs"
                placeholder={
                  "meta/llama-3.3-70b-instruct\nnvidia/llama-3.1-nemotron-70b-instruct\ndeepseek-ai/deepseek-r1\nmistralai/mixtral-8x22b-instruct-v0.1"
                }
                autoFocus
              />
            </label>
            <p className="text-[11px] text-muted-foreground">
              {t(
                "Each model will automatically receive recommended context window and capabilities based on its name.",
                "Cada modelo receberá automaticamente o tamanho de contexto e capacidades recomendadas com base no nome.",
              )}
            </p>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-border/60 pt-3">
          <Btn variant="ghost" size="sm" onClick={onClose}>
            {t("Cancel", "Cancelar")}
          </Btn>
          <Btn size="sm" onClick={save}>
            <Plus className="h-4 w-4" />
            {mode === "single"
              ? t("Add Model", "Adicionar Modelo")
              : t("Add Models in Bulk", "Adicionar Modelos em Lote")}
          </Btn>
        </div>
      </Card>
    </motion.div>
  );
}

function ProviderKeysManager({
  provider,
  onUpdate,
}: {
  provider: Provider;
  onUpdate: (updated: Provider) => void;
}) {
  const { t } = useI18n();
  const [addingKey, setAddingKey] = useState(false);
  const [editingKey, setEditingKey] = useState<ProviderKey | null>(null);
  const [keyToDelete, setKeyToDelete] = useState<ProviderKey | null>(null);
  const [label, setLabel] = useState("");
  const [keyValue, setKeyValue] = useState("");
  const [showValues, setShowValues] = useState<Record<string, boolean>>({});

  // Lista normalizada de chaves
  const keys: ProviderKey[] =
    provider.apiKeys && provider.apiKeys.length > 0
      ? provider.apiKeys
      : provider.apiKey
        ? [
            {
              id: "primary-key",
              label: t("Primary key", "Chave principal"),
              key: provider.apiKey,
              active: true,
              createdAt: Date.now(),
            },
          ]
        : [];

  const saveKey = () => {
    if (!keyValue.trim()) {
      toast.error(t("API key is required", "A chave de API é obrigatória"));
      return;
    }
    const cleanKey = keyValue.trim();
    const cleanLabel = label.trim() || t(`Key ${keys.length + 1}`, `Chave ${keys.length + 1}`);

    let updatedKeys: ProviderKey[];
    if (editingKey) {
      updatedKeys = keys.map((k) =>
        k.id === editingKey.id ? { ...k, label: cleanLabel, key: cleanKey } : k,
      );
    } else {
      const isFirst = keys.length === 0;
      const newKey: ProviderKey = {
        id: uid(),
        label: cleanLabel,
        key: cleanKey,
        active: isFirst || true,
        createdAt: Date.now(),
      };
      updatedKeys = [...keys.map((k) => (newKey.active ? { ...k, active: false } : k)), newKey];
    }

    const activeKey = updatedKeys.find((k) => k.active)?.key ?? updatedKeys[0]?.key ?? cleanKey;
    const updatedProvider: Provider = {
      ...provider,
      apiKey: activeKey,
      apiKeys: updatedKeys,
    };
    onUpdate(updatedProvider);
    toast.success(
      editingKey
        ? t("API key updated", "Chave de API atualizada")
        : t("API key added", "Nova chave de API adicionada"),
    );
    setAddingKey(false);
    setEditingKey(null);
    setLabel("");
    setKeyValue("");
  };

  const confirmDeleteKey = (target: ProviderKey) => {
    const updatedKeys = keys.filter((k) => k.id !== target.id);
    if (target.active && updatedKeys[0]) {
      updatedKeys[0].active = true;
    }
    const activeKey = updatedKeys.find((k) => k.active)?.key ?? updatedKeys[0]?.key ?? "";
    const updatedProvider: Provider = {
      ...provider,
      apiKey: activeKey,
      apiKeys: updatedKeys,
    };
    onUpdate(updatedProvider);
    toast.success(t("API key deleted", "Chave de API excluída"));
    setKeyToDelete(null);
  };

  const toggleActiveKey = (id: string) => {
    const updatedKeys = keys.map((k) => ({
      ...k,
      active: k.id === id,
    }));
    const activeKey = updatedKeys.find((k) => k.active)?.key ?? "";
    const updatedProvider: Provider = {
      ...provider,
      apiKey: activeKey,
      apiKeys: updatedKeys,
    };
    onUpdate(updatedProvider);
    toast.success(t("Active key updated for gateway", "Chave ativa definida para o gateway"));
  };

  const copyKey = (val: string) => {
    void navigator.clipboard.writeText(val);
    toast.success(t("Key copied to clipboard", "Chave copiada para a área de transferência"));
  };

  return (
    <Card className="space-y-4 border-border shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
        <div className="flex items-center gap-2">
          <Key className="h-5 w-5 text-primary" />
          <h4 className="font-semibold text-base">
            {t("Provider API Keys", "Chaves de API do Provedor")} ({keys.length})
          </h4>
        </div>
        <Btn
          size="sm"
          onClick={() => {
            setEditingKey(null);
            setLabel("");
            setKeyValue("");
            setAddingKey(true);
          }}
        >
          <Plus className="h-4 w-4" />
          {t("Add API Key", "Adicionar Chave")}
        </Btn>
      </div>

      <AnimatePresence>
        {(addingKey || editingKey) && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="font-medium text-sm">
                {editingKey
                  ? t("Edit API Key", "Editar Chave de API")
                  : t("Add New API Key", "Cadastrar Nova Chave de API")}
              </span>
              <button
                onClick={() => {
                  setAddingKey(false);
                  setEditingKey(null);
                }}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs text-muted-foreground">
                {t("Key Label (name)", "Rótulo / Nome da Chave")}
                <Input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="ex: Produção, Backup, Kilo Code"
                  autoFocus
                />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                {t("Secret API Key", "Valor da Chave de API")}
                <Input
                  type="password"
                  value={keyValue}
                  onChange={(e) => setKeyValue(e.target.value)}
                  placeholder="sk-..."
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Btn
                size="sm"
                variant="ghost"
                onClick={() => {
                  setAddingKey(false);
                  setEditingKey(null);
                }}
              >
                {t("Cancel", "Cancelar")}
              </Btn>
              <Btn size="sm" onClick={saveKey}>
                <Check className="h-4 w-4" />
                {t("Save key", "Salvar chave")}
              </Btn>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {keys.length === 0 ? (
        <div className="py-6 text-center text-xs text-muted-foreground">
          {t(
            "No API keys registered for this provider. Add one above.",
            "Nenhuma chave cadastrada para este provedor. Adicione uma acima.",
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {keys.map((k) => (
            <div
              key={k.id}
              className={cn(
                "flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 transition-colors",
                k.active
                  ? "border-success/40 bg-success/5"
                  : "border-border/80 bg-muted/20 hover:border-border",
              )}
            >
              <div className="min-w-40 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm text-foreground">{k.label}</span>
                  {k.active && (
                    <Badge tone="success" className="gap-1">
                      <ShieldCheck className="h-3 w-3" />
                      {t("Active Key", "Chave Ativa")}
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
                  <span>{showValues[k.id] ? k.key : maskKey(k.key)}</span>
                  <button
                    onClick={() => setShowValues((prev) => ({ ...prev, [k.id]: !prev[k.id] }))}
                    className="hover:text-foreground"
                    title={showValues[k.id] ? t("Hide", "Ocultar") : t("Show", "Revelar")}
                  >
                    {showValues[k.id] ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    onClick={() => copyKey(k.key)}
                    className="hover:text-foreground"
                    title={t("Copy", "Copiar")}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Btn
                  size="sm"
                  variant={k.active ? "primary" : "ghost"}
                  onClick={() => toggleActiveKey(k.id)}
                  title={t("Set as active gateway key", "Definir como chave ativa do gateway")}
                >
                  <Check className="h-3.5 w-3.5" />
                  {k.active ? t("In Use", "Em Uso") : t("Activate", "Ativar")}
                </Btn>
                <Btn
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditingKey(k);
                    setLabel(k.label);
                    setKeyValue(k.key);
                    setAddingKey(false);
                  }}
                  title={t("Edit key", "Editar chave")}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Btn>
                <Btn
                  size="sm"
                  variant="ghost"
                  onClick={() => setKeyToDelete(k)}
                  title={t("Delete key", "Excluir chave")}
                  className="hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Btn>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!keyToDelete}
        onOpenChange={(open) => !open && setKeyToDelete(null)}
        title={t("Delete API Key", "Excluir Chave de API")}
        description={t(
          "Are you sure you want to remove this API key from the provider?",
          "Tem certeza que deseja remover esta chave de API do provedor?",
        )}
        itemName={keyToDelete?.label || keyToDelete?.id}
        itemSubtext={keyToDelete?.key ? maskKey(keyToDelete.key) : undefined}
        onConfirm={() => keyToDelete && confirmDeleteKey(keyToDelete)}
      />
    </Card>
  );
}

function ProviderDetailView({
  provider,
  onBack,
  onEdit,
  onTest,
  onPullModels,
  testing,
}: {
  provider: Provider;
  onBack: () => void;
  onEdit: () => void;
  onTest: () => void;
  onPullModels: () => void;
  testing: boolean;
}) {
  const { data, update } = useStore();
  const { t } = useI18n();

  const handleProviderUpdate = (updated: Provider) => {
    update(
      (d) => ({
        ...d,
        providers: d.providers.map((p) => (p.id === updated.id ? updated : p)),
      }),
      `Updated provider ${updated.name}`,
    );
  };

  const hasBanner = Boolean(provider.bannerUrl && httpUrl(provider.bannerUrl));
  const hasLogo = Boolean(provider.imageUrl && httpUrl(provider.imageUrl));
  const providerModels = data.models.filter((m) => m.providerId === provider.id);
  const [addingModel, setAddingModel] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      className="space-y-6"
    >
      {/* 1. HERO HEADER: BANNER DA EMPRESA & AÇÕES SUPERIORES */}
      <div className="relative rounded-3xl border border-border/80 overflow-hidden shadow-2xl bg-card">
        {/* Imagem de Fundo / Banner da Empresa */}
        <div className="relative h-44 sm:h-56 md:h-64 w-full overflow-hidden bg-gradient-to-br from-primary/30 via-muted/40 to-card">
          {hasBanner ? (
            <img
              src={provider.bannerUrl}
              alt={`${provider.name} Banner`}
              className="h-full w-full object-cover object-center brightness-90 transition-transform duration-700 hover:scale-105"
            />
          ) : (
            <div className="h-full w-full flex items-center justify-center opacity-30 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/40 via-accent/20 to-transparent">
              <span className="font-mono text-7xl font-black uppercase tracking-widest text-primary/30 select-none">
                {provider.prefix}
              </span>
            </div>
          )}

          {/* Gradiente de transição para contraste dos textos */}
          <div className="absolute inset-0 bg-gradient-to-t from-card via-card/50 to-black/40" />

          {/* Barra Superior de Navegação sobre o Banner */}
          <div className="absolute top-4 left-4 right-4 flex flex-wrap items-center justify-between gap-3 z-10">
            <Btn
              variant="ghost"
              size="sm"
              onClick={onBack}
              className="glass backdrop-blur-md border border-white/20 bg-background/60 shadow-lg hover:bg-background/90"
            >
              <ArrowLeft className="h-4 w-4" />
              {t("Back to Providers", "Voltar para Provedores")}
            </Btn>

            <div className="flex flex-wrap items-center gap-2">
              {/* BOTÃO "VER SITE" OFICIAL DA EMPRESA */}
              {provider.officialUrl && httpUrl(provider.officialUrl) ? (
                <a
                  href={provider.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold bg-primary text-primary-foreground hover:brightness-110 shadow-lg shadow-primary/20 backdrop-blur-md transition-all active:scale-95 border border-primary-foreground/20"
                  title={t(
                    "Visit company website in new tab",
                    "Abrir site oficial da empresa em nova aba",
                  )}
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>{t("Visit Website", "Ver site")}</span>
                  <ExternalLink className="h-3.5 w-3.5 opacity-80" />
                </a>
              ) : (
                <Btn
                  size="sm"
                  variant="ghost"
                  className="glass backdrop-blur-md border border-white/10 bg-background/60 hover:bg-background/90"
                  onClick={onEdit}
                  title={t("Add official website URL", "Adicionar URL do site oficial")}
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>{t("+ Add Website", "+ Adicionar site")}</span>
                </Btn>
              )}

              <Btn
                size="sm"
                variant="ghost"
                className="glass backdrop-blur-md border border-white/10 bg-background/60 hover:bg-background/90"
                disabled={testing}
                onClick={onTest}
              >
                <Wifi className="h-3.5 w-3.5" />
                {testing ? "…" : t("Test Connection", "Testar Conexão")}
              </Btn>

              <Btn
                size="sm"
                variant="primary"
                className="shadow-lg shadow-primary/20 backdrop-blur-md"
                onClick={() => setAddingModel(true)}
              >
                <Plus className="h-3.5 w-3.5" />
                {t("Add Model", "Adicionar Modelo")}
              </Btn>

              <Btn
                size="sm"
                variant="ghost"
                className="glass backdrop-blur-md border border-white/10 bg-background/60 hover:bg-background/90"
                onClick={onPullModels}
              >
                <Download className="h-3.5 w-3.5" />
                {t("Pull Models", "Puxar Modelos")}
              </Btn>

              <Btn
                size="sm"
                variant="ghost"
                className="glass backdrop-blur-md border border-white/10 bg-background/60 hover:bg-background/90"
                onClick={() => handleProviderUpdate({ ...provider, hidden: !provider.hidden })}
                title={
                  provider.hidden
                    ? t("Show provider in combos", "Mostrar provedor nos combos")
                    : t("Hide provider from combos", "Ocultar provedor dos combos")
                }
              >
                {provider.hidden ? (
                  <Eye className="h-3.5 w-3.5" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" />
                )}
                {provider.hidden
                  ? t("Show in combos", "Mostrar nos combos")
                  : t("Hide from combos", "Ocultar dos combos")}
              </Btn>
              <Btn
                size="sm"
                variant="ghost"
                className="glass backdrop-blur-md border border-white/10 bg-background/60 hover:bg-background/90"
                onClick={onEdit}
                title={
                  provider.fixed
                    ? t("Add API key", "Adicionar chave de API")
                    : t("Edit provider", "Editar provedor")
                }
              >
                <Pencil className="h-3.5 w-3.5" />
                {t("Edit", "Editar")}
              </Btn>
            </div>
          </div>
        </div>

        {/* LOGO DA EMPRESA FLUTUANTE & INFORMAÇÕES DO PROVEDOR */}
        <div className="relative px-6 pb-6 pt-0">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 sm:-mt-16 mb-4">
            <div className="flex items-end gap-4">
              {/* Caixa Flutuante com a Logo Oficial */}
              <div className="relative h-24 w-24 sm:h-28 sm:w-28 rounded-2xl bg-card border-2 border-border shadow-2xl p-2.5 flex items-center justify-center shrink-0 backdrop-blur-xl z-20">
                {hasLogo ? (
                  <img
                    src={provider.imageUrl}
                    alt={`${provider.name} Logo`}
                    className="h-full w-full object-contain"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                ) : (
                  <span className="font-mono text-2xl font-black uppercase tracking-wider text-primary">
                    {provider.prefix}
                  </span>
                )}
              </div>

              {/* Título & Badges */}
              <div className="space-y-1 z-10">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                    {provider.name}
                  </h2>
                  <Badge tone="primary" className="font-mono uppercase text-xs">
                    {provider.prefix}
                  </Badge>
                  <Badge tone={provider.status === "active" ? "success" : "danger"}>
                    {provider.status}
                    {provider.latency ? ` · ${provider.latency}ms` : ""}
                  </Badge>
                  {provider.fixed && <Badge tone="primary">{t("Fixed", "Fixo")}</Badge>}
                  {provider.hidden && (
                    <Badge tone="warning">{t("Hidden from combos", "Oculto dos combos")}</Badge>
                  )}
                  {provider.blocked && <Badge tone="danger">{t("Blocked", "Bloqueado")}</Badge>}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span>
                    Base URL:{" "}
                    <code className="font-mono text-[11px] bg-muted/60 px-1.5 py-0.5 rounded">
                      {provider.baseUrl || "Default"}
                    </code>
                  </span>
                </div>
              </div>
            </div>

            {/* Métricas rápidas */}
            <div className="flex items-center gap-3 self-start sm:self-auto text-xs text-muted-foreground">
              <div className="rounded-xl border border-border/80 bg-muted/30 px-3 py-1.5 text-center">
                <span className="block text-foreground font-semibold text-sm">
                  {provider.apiKeys?.length ?? (provider.apiKey ? 1 : 0)}
                </span>
                <span>{t("API Keys", "Chaves")}</span>
              </div>
              <div className="rounded-xl border border-border/80 bg-muted/30 px-3 py-1.5 text-center">
                <span className="block text-foreground font-semibold text-sm">
                  {providerModels.length}
                </span>
                <span>{t("Models", "Modelos")}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ADICIONAR MODELO MANUALMENTE */}
      <AnimatePresence>
        {addingModel && (
          <AddManualModel defaultProviderId={provider.id} onClose={() => setAddingModel(false)} />
        )}
      </AnimatePresence>

      {/* 2. GERENCIADOR DE CHAVES DE API DO PROVEDOR */}
      <ProviderKeysManager provider={provider} onUpdate={handleProviderUpdate} />

      {/* 3. CATÁLOGO DE MODELOS DO PROVEDOR */}
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-border/60 pb-2">
          <SectionTitle>
            {t("Models of", "Modelos de")} {provider.name} ({providerModels.length})
          </SectionTitle>
        </div>
        <ModelsBoxer providerId={provider.id} />
      </div>
    </motion.div>
  );
}

export function ProvidersBoxer() {
  const { data, update, testProvider } = useStore();
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [f, setF] = useState<"all" | "configured">("all");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Provider | undefined>();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [importing, setImporting] = useState<Provider | undefined>();
  const [busy, setBusy] = useState<string | null>(null);
  const [providerToDelete, setProviderToDelete] = useState<Provider | null>(null);
  const list = data.providers
    .filter(
      (p) =>
        p.name.toLowerCase().includes(q.toLowerCase()) &&
        (f === "all" || (f === "configured" && (Boolean(p.apiKey) || Boolean(p.apiKeys?.length)))),
    )
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  const test = async (p: Provider) => {
    setBusy(p.id);
    try {
      const result = await testProvider(p.id);
      update(
        (d) => ({
          ...d,
          providers: d.providers.map((x) =>
            x.id === p.id
              ? { ...x, status: result.ok ? "active" : "error", latency: result.latency }
              : x,
          ),
        }),
        `Tested ${p.name}: ${result.ok ? `HTTP ${result.status}` : result.message || result.error}`,
      );
      if (result.ok) {
        toast.success(`${p.name}: HTTP ${result.status} · ${result.latency} ms`);
      } else {
        toast.error(`${p.name}: ${result.message || result.error}`);
      }
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setBusy(null);
    }
  };
  const toggleProviderHidden = (p: Provider) => {
    update(
      (d) => ({
        ...d,
        providers: d.providers.map((x) => (x.id === p.id ? { ...x, hidden: !x.hidden } : x)),
      }),
      `${p.hidden ? "Shown" : "Hidden"} provider ${p.name} in combos`,
    );
    toast.success(
      p.hidden
        ? t(`${p.name} will be used in combos again`, `${p.name} voltará a ser usado nos combos`)
        : t(
            `${p.name} is hidden and will be skipped in combos`,
            `${p.name} está oculto e será pulado nos combos`,
          ),
    );
  };
  const confirmDeleteProvider = (p: Provider) => {
    if (p.fixed) return;
    update(
      (d) => ({
        ...removeModels(
          d,
          d.models.filter((m) => m.providerId === p.id).map((m) => m.id),
        ),
        providers: d.providers.filter((x) => x.id !== p.id),
      }),
      `Removed provider ${p.name}`,
    );
    toast.success(t(`Provider ${p.name} deleted`, `Provedor ${p.name} excluído`));
    setProviderToDelete(null);
  };
  const selectedProvider = data.providers.find((p) => p.id === selectedId);

  return (
    <div className="space-y-4">
      <AnimatePresence>
        {creating && (
          <CreateProvider
            key={editing?.id ?? "new"}
            provider={editing}
            onClose={() => {
              setCreating(false);
              setEditing(undefined);
            }}
          />
        )}
        {importing && (
          <ImportModels
            key={importing.id}
            provider={importing}
            onClose={() => setImporting(undefined)}
          />
        )}
      </AnimatePresence>

      {selectedProvider ? (
        <ProviderDetailView
          key={selectedProvider.id}
          provider={selectedProvider}
          onBack={() => setSelectedId(null)}
          onEdit={() => {
            setEditing(selectedProvider);
            setCreating(true);
          }}
          onTest={() => void test(selectedProvider)}
          onPullModels={() => setImporting(selectedProvider)}
          testing={busy === selectedProvider.id}
        />
      ) : (
        <div>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div className="relative min-w-48 flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="pl-9"
                placeholder={t("Search providers…", "Buscar provedores…")}
              />
            </div>
            <Btn
              onClick={() => {
                setEditing(undefined);
                setCreating(true);
              }}
            >
              <Plus className="h-4 w-4" />
              {t("Create Custom Provider", "Cadastrar Provedor")}
            </Btn>
          </div>
          <div className="mb-4">
            <Pills
              value={f}
              onChange={setF}
              options={[
                { v: "all", l: t("All", "Todos") },
                { v: "configured", l: t("Configured", "Configurados") },
              ]}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {list.map((p, i) => (
              <motion.div
                key={p.id}
                layout
                initial={{ opacity: 0, rotateY: -30 }}
                animate={{ opacity: 1, rotateY: 0 }}
                transition={{ delay: i * 0.04 }}
              >
                <Card className="space-y-3 hover:border-primary/40 transition-colors group">
                  <div className="flex items-start gap-3">
                    {/* Logo da Empresa */}
                    <div
                      className="h-14 w-14 rounded-2xl bg-muted/40 border border-border/80 p-2 flex items-center justify-center shrink-0 cursor-pointer hover:scale-105 transition-transform"
                      onClick={() => setSelectedId(p.id)}
                      title={t(`Open ${p.name} details`, `Abrir detalhes de ${p.name}`)}
                    >
                      {p.imageUrl && httpUrl(p.imageUrl) ? (
                        <img
                          src={p.imageUrl}
                          alt={p.name}
                          className="h-full w-full object-contain"
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                        />
                      ) : (
                        <span className="font-mono text-sm font-bold uppercase text-primary">
                          {p.prefix}
                        </span>
                      )}
                    </div>

                    {/* Nome, Chaves e Site */}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          className="text-left text-base sm:text-lg font-bold text-foreground hover:text-primary transition-colors truncate"
                          onClick={() => setSelectedId(p.id)}
                        >
                          {p.name}
                        </button>
                        <OfficialSite provider={p} />
                      </div>
                      <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
                        <span>{maskKey(p.apiKey)}</span>
                        <Badge tone="muted" className="text-[10px]">
                          {p.apiKeys?.length ?? (p.apiKey ? 1 : 0)} {t("keys", "chaves")}
                        </Badge>
                      </div>
                    </div>
                  </div>

                  {/* Status & Metadados */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-t border-border/40 pt-2 text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <span>
                        {data.models.filter((m) => m.providerId === p.id).length}{" "}
                        {t("models", "modelos")}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {p.fixed && <Badge tone="primary">{t("Fixed", "Fixo")}</Badge>}
                      {p.hidden && <Badge tone="warning">{t("Hidden", "Oculto")}</Badge>}
                      <Badge
                        tone={
                          p.status === "active"
                            ? "success"
                            : p.status === "error"
                              ? "danger"
                              : "muted"
                        }
                      >
                        {p.status}
                        {p.latency ? ` · ${p.latency}ms` : ""}
                      </Badge>
                    </div>
                  </div>

                  {/* Botões de Ação do Card */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Btn size="sm" variant="primary" onClick={() => setSelectedId(p.id)}>
                      <Eye className="h-3.5 w-3.5" />
                      {t("Open Details", "Entrar")}
                    </Btn>
                    <Btn
                      size="sm"
                      variant="ghost"
                      disabled={busy === p.id || p.blocked}
                      onClick={() => void test(p)}
                    >
                      <Wifi className="h-3.5 w-3.5" />
                      {busy === p.id ? "…" : t("Test", "Testar")}
                    </Btn>
                    <Btn
                      size="sm"
                      variant="ghost"
                      disabled={p.blocked}
                      onClick={() => setImporting(p)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      {t("Pull", "Puxar")}
                    </Btn>
                    <Btn
                      size="sm"
                      variant="ghost"
                      aria-label={
                        p.hidden
                          ? t("Show provider in combos", "Mostrar provedor nos combos")
                          : t("Hide provider from combos", "Ocultar provedor dos combos")
                      }
                      title={
                        p.hidden
                          ? t("Show in combos", "Mostrar nos combos")
                          : t("Hide from combos", "Ocultar dos combos")
                      }
                      onClick={() => toggleProviderHidden(p)}
                    >
                      {p.hidden ? (
                        <Eye className="h-3.5 w-3.5" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5" />
                      )}
                    </Btn>
                    <Btn
                      size="sm"
                      variant="ghost"
                      aria-label={
                        p.fixed
                          ? t("Add API key", "Adicionar chave de API")
                          : t("Edit provider", "Editar provedor")
                      }
                      title={
                        p.fixed
                          ? t("Add API key", "Adicionar chave de API")
                          : t("Edit provider", "Editar provedor")
                      }
                      onClick={() => {
                        setEditing(p);
                        setCreating(true);
                      }}
                    >
                      {p.fixed ? (
                        <Key className="h-3.5 w-3.5" />
                      ) : (
                        <Pencil className="h-3.5 w-3.5" />
                      )}
                    </Btn>
                    {!p.fixed && (
                      <Btn
                        size="sm"
                        variant="ghost"
                        aria-label={t("Delete provider", "Excluir provedor")}
                        title={t("Delete provider", "Excluir provedor")}
                        onClick={() => setProviderToDelete(p)}
                        className="hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Btn>
                    )}
                  </div>
                </Card>
              </motion.div>
            ))}
          </div>
          {list.length === 0 && (
            <Empty>{t("No providers found.", "Nenhum provedor encontrado.")}</Empty>
          )}
        </div>
      )}

      <ConfirmDialog
        open={!!providerToDelete}
        onOpenChange={(open) => !open && setProviderToDelete(null)}
        title={t("Delete Provider", "Excluir Provedor")}
        description={t(
          "All configured API keys and linked models for this provider will also be removed permanently.",
          "Todas as chaves de API e modelos vinculados a este provedor também serão removidos permanentemente.",
        )}
        itemName={providerToDelete?.name}
        itemSubtext={
          providerToDelete
            ? `${data.models.filter((m) => m.providerId === providerToDelete.id).length} ${t("models", "modelos")}`
            : undefined
        }
        onConfirm={() => providerToDelete && confirmDeleteProvider(providerToDelete)}
      />
    </div>
  );
}

export function ModelsBoxer({ providerId }: { providerId?: string } = {}) {
  const { data, update, testModels } = useStore();
  const { t } = useI18n();
  const [f, setF] = useState<"all" | keyof Caps>("all");
  const [q, setQ] = useState("");
  const [visibility, setVisibility] = useState<"visible" | "hidden">("visible");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [testingIds, setTestingIds] = useState<string[]>([]);
  const [addingManual, setAddingManual] = useState(false);
  const [modelToDelete, setModelToDelete] = useState<Model | null>(null);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const allModels = data.models.filter((m) => !providerId || m.providerId === providerId);
  const runTests = async (ids: string[]) => {
    if (!ids.length || testingIds.length > 0) return;
    setTestingIds(ids);
    try {
      await testModels(ids);
      toast.success(
        t(
          `Live tests completed: ${ids.length} models`,
          `Testes reais concluídos: ${ids.length} modelos`,
        ),
      );
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setTestingIds([]);
    }
  };
  const reasonLabel = (reason: ModelTestResult["reason"]) => {
    switch (reason) {
      case "response":
        return t("HTTP response received", "Resposta HTTP recebida");
      case "missing-provider":
        return t("Provider not found", "Provedor não encontrado");
      case "blocked":
        return t("Provider blocked", "Provedor bloqueado");
      case "missing-key":
        return t("No registered provider key", "Sem chave cadastrada no provedor");
      case "quarantined":
        return t("Model quarantined", "Modelo em quarentena");
      case "connection-error":
        return t("Provider endpoint unreachable", "Endpoint do provedor inacessível");
    }
  };
  const list = data.models.filter(
    (m) =>
      (!providerId || m.providerId === providerId) &&
      !!m.hidden === (visibility === "hidden") &&
      (f === "all" || m.caps[f]) &&
      m.prefixedId.toLowerCase().includes(q.toLowerCase()),
  );
  const chosen = selectedIds.filter((id) => list.some((m) => m.id === id));
  const removableChosen = chosen.filter((id) => !list.find((m) => m.id === id)?.fixed);
  const pName = (id: string) => data.providers.find((p) => p.id === id)?.name ?? id;
  const bulkHide = () => {
    update(
      (d) => setModelsHidden(d, chosen, visibility === "visible"),
      `Changed visibility of ${chosen.length} models`,
    );
    setSelectedIds([]);
  };
  const bulkDelete = () => {
    if (!removableChosen.length) return;
    setIsBulkDeleting(true);
  };
  const confirmBulkDelete = () => {
    const count = removableChosen.length;
    update((d) => removeModels(d, removableChosen), `Deleted ${count} models`);
    setSelectedIds([]);
    toast.success(t(`${count} models deleted`, `${count} modelos excluídos`));
    setIsBulkDeleting(false);
  };
  const confirmDeleteSingleModel = (m: Model) => {
    if (m.fixed) return;
    update((d) => removeModels(d, [m.id]), `Deleted model ${m.prefixedId}`);
    toast.success(t(`Model ${m.prefixedId} deleted`, `Modelo ${m.prefixedId} excluído`));
    setModelToDelete(null);
  };
  return (
    <div>
      <AnimatePresence>
        {addingManual && (
          <AddManualModel defaultProviderId={providerId} onClose={() => setAddingManual(false)} />
        )}
      </AnimatePresence>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Btn size="sm" variant="primary" onClick={() => setAddingManual(true)}>
          <Plus className="h-4 w-4" />
          {t("Add Model", "Adicionar Modelo")}
        </Btn>
        <Badge tone="success">{t("Live HTTP tests", "Testes HTTP reais")}</Badge>
        <Btn
          size="sm"
          variant="ghost"
          disabled={!allModels.length || testingIds.length > 0}
          onClick={() => void runTests(allModels.map((m) => m.id))}
        >
          <Wifi className="h-4 w-4" />
          {t("Test all models", "Testar todos os modelos")} ({allModels.length})
        </Btn>
        <Btn
          size="sm"
          disabled={!chosen.length || testingIds.length > 0}
          onClick={() => void runTests(chosen)}
        >
          <Wifi className="h-4 w-4" />
          {t("Test selected", "Testar selecionados")} ({chosen.length})
        </Btn>
        <Btn
          size="sm"
          variant="ghost"
          disabled={!allModels.length}
          onClick={() => {
            let count = 0;
            update((d) => {
              const updated = d.models.map((m) => {
                if (m.fixed) return m;
                const ideal = guessContext(m.name);
                if (m.context !== ideal) {
                  count++;
                  return { ...m, context: ideal };
                }
                return m;
              });
              return { ...d, models: updated };
            }, "Updated model context windows to recommended values");
            toast.success(
              t(
                `Updated context for ${count} models to modern specs`,
                `Contexto de ${count} modelos atualizado para especificações reais!`,
              ),
            );
          }}
          title={t(
            "Recalculate context size for all models",
            "Recalcular tamanho de contexto para todos os modelos",
          )}
        >
          <Sparkles className="h-4 w-4 text-primary" />
          {t("Fix Context Sizes", "Ajustar Contextos")}
        </Btn>
        {testingIds.length > 0 && (
          <span
            role="status"
            className="inline-flex items-center gap-2 text-xs text-muted-foreground"
          >
            <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" />
            {t("Running live tests…", "Executando testes reais…")} ({testingIds.length})
          </span>
        )}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Pills
          value={visibility}
          onChange={(v) => {
            setVisibility(v);
            setSelectedIds([]);
          }}
          options={[
            { v: "visible", l: t("Visible", "Visíveis") },
            { v: "hidden", l: t("Hidden", "Ocultos") },
          ]}
        />
        <OfficialSite provider={data.providers.find((p) => p.id === providerId)} />
        <span className="ml-auto text-xs text-muted-foreground">
          {chosen.length} {t("selected", "selecionados")}
        </span>
        <Btn size="sm" variant="ghost" disabled={!chosen.length} onClick={bulkHide}>
          {visibility === "visible" ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          {visibility === "visible"
            ? t("Hide selected", "Ocultar selecionados")
            : t("Show selected", "Mostrar selecionados")}
        </Btn>
        <Btn size="sm" variant="danger" disabled={!removableChosen.length} onClick={bulkDelete}>
          <Trash2 className="h-4 w-4" />
          {t("Delete selected", "Excluir selecionados")} ({removableChosen.length})
        </Btn>
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Pills
          value={f}
          onChange={setF}
          options={[
            { v: "all", l: t("All", "Todos") },
            { v: "vision", l: t("Vision", "Visão") },
            { v: "ocr", l: "OCR" },
            { v: "search", l: t("Search", "Busca") },
            { v: "tools", l: "Tools" },
          ]}
        />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("Filter id…", "Filtrar id…")}
          className="w-48"
        />
      </div>
      <Table>
        <thead>
          <tr>
            <Th>
              <input
                type="checkbox"
                aria-label={t("Select all models", "Selecionar todos os modelos")}
                checked={list.length > 0 && chosen.length === list.length}
                onChange={(e) => setSelectedIds(e.target.checked ? list.map((m) => m.id) : [])}
              />
            </Th>
            <Th>{t("Provider", "Provedor")}</Th>
            <Th>ID</Th>
            <Th>{t("Context", "Contexto")}</Th>
            <Th>{t("Capabilities", "Capacidades")}</Th>
            <Th>{t("Live test result", "Resultado do teste real")}</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {list.map((m) => (
            <tr key={m.id}>
              <Td>
                <input
                  type="checkbox"
                  aria-label={t(`Select ${m.prefixedId}`, `Selecionar ${m.prefixedId}`)}
                  checked={chosen.includes(m.id)}
                  onChange={(e) =>
                    setSelectedIds((v) =>
                      e.target.checked ? [...v, m.id] : v.filter((id) => id !== m.id),
                    )
                  }
                />
              </Td>
              <Td>
                {pName(m.providerId)}
                <div>
                  <OfficialSite provider={data.providers.find((p) => p.id === m.providerId)} />
                </div>
              </Td>
              <Td className="font-mono text-xs">
                {m.prefixedId}
                {m.fixed && (
                  <Badge tone="primary" className="ml-2">
                    {t("Fixed", "Fixo")}
                  </Badge>
                )}
                {m.quarantined && (
                  <Badge tone="danger" className="ml-2">
                    <AlertTriangle className="h-3 w-3" />
                    {t("Quarantine", "Quarentena")}
                  </Badge>
                )}
              </Td>
              <Td className="tabular-nums">
                <select
                  value={m.context}
                  disabled={m.fixed}
                  onChange={(e) => {
                    const nextContext = Number(e.target.value);
                    update(
                      (d) => ({
                        ...d,
                        models: d.models.map((x) =>
                          x.id === m.id ? { ...x, context: nextContext } : x,
                        ),
                      }),
                      `Changed context of ${m.name} to ${nextContext}`,
                    );
                    toast.success(
                      t(
                        `Context updated to ${nextContext >= 1e6 ? `${nextContext / 1e6}M` : `${Math.round(nextContext / 1000)}k`}`,
                        `Contexto atualizado para ${nextContext >= 1e6 ? `${nextContext / 1e6}M` : `${Math.round(nextContext / 1000)}k`}`,
                      ),
                    );
                  }}
                  className="rounded-lg border border-border/80 bg-muted/40 px-2 py-1 text-xs font-mono font-medium focus:ring-1 focus:ring-primary cursor-pointer hover:border-primary/50 transition-colors"
                  title={t(
                    "Click to change context window size",
                    "Clique para alterar o tamanho de contexto",
                  )}
                >
                  <option value={4096}>4K</option>
                  <option value={8192}>8K</option>
                  <option value={16384}>16K</option>
                  <option value={32768}>32K</option>
                  <option value={64000}>64K</option>
                  <option value={128000}>128K</option>
                  <option value={200000}>200K</option>
                  <option value={1000000}>1M</option>
                  <option value={2000000}>2M</option>
                  {![4096, 8192, 16384, 32768, 64000, 128000, 200000, 1000000, 2000000].includes(
                    m.context,
                  ) && (
                    <option value={m.context}>
                      {m.context >= 1e6
                        ? `${m.context / 1e6}M`
                        : `${Math.round(m.context / 1000)}K`}
                    </option>
                  )}
                </select>
              </Td>
              <Td className="space-x-1">
                {m.caps.vision && <Badge tone="primary">{t("Vision", "Visão")}</Badge>}
                {m.caps.ocr && <Badge tone="warning">OCR</Badge>}
                {m.caps.search && <Badge tone="success">{t("Search", "Busca")}</Badge>}
                {m.caps.tools && <Badge>Tools</Badge>}
              </Td>
              <Td>
                {testingIds.includes(m.id) ? (
                  <Badge>
                    <LoaderCircle className="h-3 w-3 animate-spin motion-reduce:animate-none" />
                    {t("Testing…", "Testando…")}
                  </Badge>
                ) : m.testResult ? (
                  <div
                    className="space-y-1"
                    title={m.testResult.detail ?? reasonLabel(m.testResult.reason)}
                  >
                    <Badge tone={m.testResult.status === "online" ? "success" : "danger"}>
                      {m.testResult.status === "online"
                        ? t("Online · HTTP", "Online · HTTP")
                        : t("Failed · HTTP", "Falhou · HTTP")}
                    </Badge>
                    <div className="text-xs text-muted-foreground">
                      {m.testResult.status === "online"
                        ? `${m.testResult.latency} ms`
                        : reasonLabel(m.testResult.reason)}
                    </div>
                    <time
                      className="block whitespace-nowrap text-xs text-muted-foreground"
                      dateTime={new Date(m.testResult.checkedAt).toISOString()}
                    >
                      {new Date(m.testResult.checkedAt).toLocaleString()}
                    </time>
                  </div>
                ) : (
                  <Badge>{t("Not tested", "Não testado")}</Badge>
                )}
              </Td>
              <Td>
                <div className="flex gap-1">
                  <Btn
                    size="sm"
                    variant="ghost"
                    disabled={testingIds.length > 0}
                    title={t("Test model against live endpoint", "Testar modelo no endpoint real")}
                    aria-label={t(`Test ${m.prefixedId}`, `Testar ${m.prefixedId}`)}
                    onClick={() => void runTests([m.id])}
                  >
                    <Wifi className="h-4 w-4" />
                  </Btn>
                  <Btn
                    size="sm"
                    variant="ghost"
                    title={
                      m.hidden
                        ? t("Show model", "Mostrar modelo")
                        : t("Hide model", "Ocultar modelo")
                    }
                    aria-label={
                      m.hidden
                        ? t("Show model", "Mostrar modelo")
                        : t("Hide model", "Ocultar modelo")
                    }
                    onClick={() =>
                      update(
                        (d) => ({
                          ...d,
                          models: d.models.map((x) =>
                            x.id === m.id ? { ...x, hidden: !x.hidden } : x,
                          ),
                        }),
                        `Toggled model visibility ${m.prefixedId}`,
                      )
                    }
                  >
                    {m.hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Btn>
                  {!m.fixed && (
                    <Btn
                      size="sm"
                      variant="ghost"
                      title={t("Delete model", "Excluir modelo")}
                      aria-label={t("Delete model", "Excluir modelo")}
                      onClick={() => setModelToDelete(m)}
                      className="hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Btn>
                  )}
                  <button
                    aria-label="copy"
                    onClick={() => {
                      navigator.clipboard?.writeText(m.prefixedId);
                      toast.success(t("ID copied", "ID copiado"));
                    }}
                  >
                    <Copy className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                  </button>
                </div>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>

      <ConfirmDialog
        open={!!modelToDelete}
        onOpenChange={(open) => !open && setModelToDelete(null)}
        title={t("Delete Model", "Excluir Modelo")}
        description={t(
          "Are you sure you want to remove this model from the gateway catalog? Incoming requests for this model will no longer resolve.",
          "Tem certeza que deseja remover este modelo do catálogo do gateway? Requisições direcionadas a ele não serão mais roteadas.",
        )}
        itemName={modelToDelete?.prefixedId}
        itemSubtext={modelToDelete ? pName(modelToDelete.providerId) : undefined}
        onConfirm={() => modelToDelete && confirmDeleteSingleModel(modelToDelete)}
      />

      <ConfirmDialog
        open={isBulkDeleting}
        onOpenChange={setIsBulkDeleting}
        title={t("Delete Selected Models", "Excluir Modelos Selecionados")}
        description={t(
          `Are you sure you want to remove ${removableChosen.length} selected custom models from the catalog? Fixed models are never deleted. This action cannot be undone.`,
          `Tem certeza que deseja remover ${removableChosen.length} modelos personalizados selecionados do catálogo? Modelos fixos nunca são excluídos. Esta ação não pode ser desfeita.`,
        )}
        itemName={`${removableChosen.length} ${t("custom models selected", "modelos personalizados selecionados")}`}
        confirmLabel={t(
          `Delete ${removableChosen.length} Models`,
          `Excluir ${removableChosen.length} Modelos`,
        )}
        onConfirm={confirmBulkDelete}
      />
    </div>
  );
}

const COMBO_TYPES: ComboType[] = ["normal", "smart", "vision", "ocr"];
const typeLabel: Record<ComboType, string> = {
  normal: "Normal",
  smart: "Smart",
  vision: "Vision Interceptor",
  ocr: "OCR Interceptor",
};

type ComboDraft = {
  id?: string;
  name: string;
  type: ComboType;
  models: string[];
  active: boolean;
  interceptor: boolean;
  fixed?: boolean;
};

export function CombosBoxer() {
  const { data, update } = useStore();
  const { t } = useI18n();
  const [draft, setDraft] = useState<ComboDraft | null>(null);
  const providerOf = (pid: string) => {
    const m = data.models.find((x) => x.prefixedId === pid);
    return data.providers.find((p) => p.id === m?.providerId)?.name ?? "—";
  };
  const visibleIds = (ids: string[]) =>
    ids.filter((id) => visibleModels(data).some((m) => m.prefixedId === id));
  const move = (arr: string[], i: number, d: number) => {
    const a = [...arr];
    const j = i + d;
    const first = a[i];
    const second = a[j];
    if (first === undefined || second === undefined) return a;
    a[i] = second;
    a[j] = first;
    return a;
  };
  const save = () => {
    if (!draft || draft.fixed) return;
    const n = draft.name.trim().toLowerCase().replace(/\s+/g, "-");
    if (!n) {
      toast.error(t("Name is required", "Nome é obrigatório"));
      return;
    }
    const combo = { ...draft, name: n, id: draft.id ?? uid(), fixed: false };
    update(
      (d) => ({
        ...d,
        combos: draft.id
          ? d.combos.map((c) => (c.id === draft.id ? combo : c))
          : [...d.combos, combo],
      }),
      `${draft.id ? "Updated" : "Created"} combo ${n}`,
    );
    toast.success(t("Combo saved", "Combo salvo"));
    setDraft(null);
  };
  const remove = (id: string, name: string) =>
    update(
      (d) => ({ ...d, combos: d.combos.filter((x) => x.id !== id || x.fixed) }),
      `Deleted combo ${name}`,
    );
  const duplicate = (combo: (typeof data.combos)[number]) =>
    setDraft({
      name: `${combo.name}-copy`,
      type: combo.type,
      models: [...combo.models],
      active: combo.active,
      interceptor: !!combo.interceptor,
      fixed: false,
    });

  return (
    <div>
      <div className="mb-5 flex justify-end">
        <Btn
          onClick={() =>
            setDraft({ name: "", type: "normal", models: [], active: true, interceptor: false })
          }
        >
          <Plus className="h-4 w-4" />
          {t("New combo", "Novo combo")}
        </Btn>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {data.combos.map((c) => {
          const ids = visibleIds(c.models);
          const provs = [...new Set(ids.map(providerOf))];
          return (
            <Card
              key={c.id}
              className="cursor-pointer space-y-3 transition hover:-translate-y-0.5 hover:shadow-lg"
              onClick={() => setDraft({ ...c, interceptor: !!c.interceptor })}
            >
              <div className="flex items-center gap-2">
                <span className="flex-1 truncate font-mono text-sm font-semibold">{c.name}</span>
                <Badge tone="primary">{typeLabel[c.type]}</Badge>
                {c.fixed && <Badge tone="success">{t("Fixed", "Fixo")}</Badge>}
                <button
                  aria-label={
                    c.fixed
                      ? t(`View ${c.name}`, `Ver ${c.name}`)
                      : t(`Edit ${c.name}`, `Editar ${c.name}`)
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    setDraft({ ...c, interceptor: !!c.interceptor });
                  }}
                >
                  {c.fixed ? (
                    <Eye className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                  ) : (
                    <Pencil className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                  )}
                </button>
                <button
                  aria-label={t(`Duplicate ${c.name}`, `Duplicar ${c.name}`)}
                  title={t("Duplicate as a custom combo", "Duplicar como combo personalizado")}
                  onClick={(e) => {
                    e.stopPropagation();
                    duplicate(c);
                  }}
                >
                  <Copy className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                </button>
                {!c.fixed && (
                  <button
                    aria-label={t(`Delete ${c.name}`, `Excluir ${c.name}`)}
                    onClick={(e) => {
                      e.stopPropagation();
                      remove(c.id, c.name);
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs text-muted-foreground">
                <span>
                  {ids.length} {t("models", "modelos")}
                </span>
                <span>·</span>
                <span className="truncate">
                  {provs.join(", ") || t("No providers", "Sem provedores")}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge tone={c.active ? "success" : "muted"}>
                  {c.active ? t("Enabled", "Ativo") : t("Disabled", "Inativo")}
                </Badge>
                {c.interceptor && <Badge>{t("Global interceptor", "Interceptor global")}</Badge>}
              </div>
            </Card>
          );
        })}
      </div>
      {data.combos.length === 0 && (
        <SectionTitle>{t("No combos yet.", "Nenhum combo ainda.")}</SectionTitle>
      )}

      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className=" max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {draft?.fixed
                ? t("Fixed combo", "Combo fixo")
                : draft?.id
                  ? t("Edit combo", "Editar combo")
                  : t("New combo", "Novo combo")}
            </DialogTitle>
            <DialogDescription>
              {draft?.fixed
                ? t(
                    "This combo is fixed and cannot be edited or deleted. Providers without an API key, and hidden providers, are skipped automatically. Duplicate it to create your own version.",
                    "Este combo é fixo e não pode ser editado nem excluído. Provedores sem chave de API e provedores ocultos são pulados automaticamente. Duplique para criar sua própria versão.",
                  )
                : t(
                    "Choose providers and models, set priority, then save.",
                    "Escolha provedores e modelos, defina a prioridade e salve.",
                  )}
            </DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Input
                  aria-label={t("Combo name", "Nome do combo")}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder={t("new-combo-name", "nome-do-combo")}
                  disabled={draft.fixed}
                  className="min-w-48 flex-1"
                />
                <Select
                  disabled={draft.fixed}
                  value={draft.type}
                  onChange={(e) => setDraft({ ...draft, type: e.target.value as ComboType })}
                  className="w-48"
                >
                  {COMBO_TYPES.map((c) => (
                    <option key={c} value={c}>
                      {typeLabel[c]}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex flex-wrap gap-3">
                <Toggle
                  disabled={draft.fixed}
                  checked={draft.interceptor}
                  onChange={(v) => setDraft({ ...draft, interceptor: v })}
                  label={t("Global interceptor", "Interceptor global")}
                />
                <Toggle
                  disabled={draft.fixed}
                  checked={draft.active}
                  onChange={(v) => setDraft({ ...draft, active: v })}
                  label={t("Combo enabled", "Combo ativo")}
                />
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <div className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
                    {t("In this combo", "Neste combo")}
                  </div>
                  <ol className="space-y-1.5">
                    {visibleIds(draft.models).map((m, i) => (
                      <li
                        key={m}
                        className="flex items-center gap-2 rounded-xl bg-muted/60 px-3 py-1.5 text-xs"
                      >
                        <Badge tone="primary">P{i + 1}</Badge>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-mono">{m}</span>
                          <span className="block text-[10px] text-muted-foreground">
                            {providerOf(m)}
                          </span>
                        </span>
                        <button
                          disabled={draft.fixed}
                          aria-label="up"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              models: move(draft.models, draft.models.indexOf(m), -1),
                            })
                          }
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          disabled={draft.fixed}
                          aria-label="down"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              models: move(draft.models, draft.models.indexOf(m), 1),
                            })
                          }
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          disabled={draft.fixed}
                          aria-label={t(`Remove ${m}`, `Remover ${m}`)}
                          onClick={() =>
                            setDraft({ ...draft, models: draft.models.filter((x) => x !== m) })
                          }
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                    {visibleIds(draft.models).length === 0 && (
                      <li className="text-xs text-muted-foreground">
                        {t("No models yet.", "Nenhum modelo ainda.")}
                      </li>
                    )}
                  </ol>
                </div>
                <div>
                  <div className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
                    {t("Add models", "Adicionar modelos")}
                  </div>
                  {draft.fixed ? (
                    <p className="text-xs text-muted-foreground">
                      {t(
                        "Add API keys to the providers above, or hide a provider to skip it. No key means that model is skipped.",
                        "Adicione chaves de API aos provedores acima ou oculte um provedor para pulá-lo. Sem chave, o modelo é pulado.",
                      )}
                    </p>
                  ) : (
                    <ComboModelPicker
                      excluded={draft.models}
                      onAdd={(id) => setDraft({ ...draft, models: [...draft.models, id] })}
                    />
                  )}
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Btn variant="ghost" onClick={() => setDraft(null)}>
              {draft?.fixed ? t("Close", "Fechar") : t("Cancel", "Cancelar")}
            </Btn>
            {draft?.fixed ? (
              <Btn
                onClick={() =>
                  setDraft({
                    name: `${draft.name}-copy`,
                    type: draft.type,
                    models: [...draft.models],
                    active: draft.active,
                    interceptor: draft.interceptor,
                    fixed: false,
                  })
                }
              >
                <Copy className="h-4 w-4" />
                {t("Duplicate combo", "Duplicar combo")}
              </Btn>
            ) : (
              <Btn onClick={save}>{t("Save combo", "Salvar combo")}</Btn>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ComboModelPicker({
  excluded,
  onAdd,
}: {
  excluded: string[];
  onAdd: (id: string) => void;
}) {
  const { data } = useStore();
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const models = visibleModels(data).filter(
    (m) =>
      !excluded.includes(m.prefixedId) &&
      `${m.name} ${data.providers.find((p) => p.id === m.providerId)?.name}`
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <div className="space-y-2 border-t border-border pt-3">
      <Input
        aria-label={t("Search combo models", "Buscar modelos para combo")}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t("Search providers or models…", "Buscar provedores ou modelos…")}
      />
      <div className="max-h-72 space-y-3 overflow-y-auto">
        {data.providers
          .filter((p) => models.some((m) => m.providerId === p.id))
          .map((p) => (
            <div key={p.id}>
              <div className="mb-1 text-xs font-semibold text-muted-foreground">{p.name}</div>
              {models
                .filter((m) => m.providerId === p.id)
                .map((m) => (
                  <div key={m.id} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 break-all font-mono text-xs">
                      {m.prefixedId}
                    </span>
                    <Btn
                      size="sm"
                      variant="ghost"
                      aria-label={t(`Add ${m.prefixedId}`, `Adicionar ${m.prefixedId}`)}
                      onClick={() => onAdd(m.prefixedId)}
                    >
                      <Plus className="h-4 w-4" />
                    </Btn>
                  </div>
                ))}
            </div>
          ))}
      </div>
    </div>
  );
}
