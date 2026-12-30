import { ImagePlus, Send, Trash2, X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge, Btn, Input, Select } from "@/components/metro-ui";
import { sourceAllowed } from "@/lib/access";
import { errorMessage } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { playgroundModels } from "@/lib/playground";
import { uid, useStore } from "@/lib/store";

type Msg = {
  id: string;
  role: "user" | "assistant";
  text: string;
  image?: string | undefined;
  meta?: {
    model: string;
    latency: number;
    tin: number;
    tout: number;
    vision?: string | undefined;
  };
};

export function PlaygroundBoxer() {
  const { data, chat } = useStore();
  const { t } = useI18n();
  const [source, setSource] = useState(() => {
    const provider = data.providers.find(
      (p) => !p.blocked && sourceAllowed(data, `provider:${p.id}`),
    );
    if (provider) return `provider:${provider.id}`;
    return `combo:${data.combos.find((c) => c.active && sourceAllowed(data, `combo:${c.id}`))?.id ?? ""}`;
  });
  const availableModels = playgroundModels(data, source);
  const [target, setTarget] = useState("");
  const selectedModel = availableModels.find((m) => m.prefixedId === target) ?? availableModels[0];
  const [input, setInput] = useState("");
  const [image, setImage] = useState<string | undefined>();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [msgs]);

  const send = async () => {
    if (!input.trim() || sending) return;
    const model = selectedModel;
    if (!model) {
      toast.error(
        t(
          "Register a provider and model in the Catalog first",
          "Cadastre um provedor e modelo no Catálogo primeiro",
        ),
      );
      return;
    }
    const prompt = input;
    const attached = image;
    setMsgs((m) => [...m, { id: uid(), role: "user", text: prompt, image: attached }]);
    setInput("");
    setImage(undefined);
    setSending(true);
    try {
      const response = await chat({
        source,
        model: model.prefixedId,
        messages: [{ role: "user", content: prompt }],
        ...(attached ? { image: attached } : {}),
      });
      if (response.error) {
        toast.error(response.error);
        setMsgs((m) => [
          ...m,
          { id: uid(), role: "assistant", text: response.error ?? "", meta: response.meta },
        ]);
      } else {
        setMsgs((m) => [
          ...m,
          {
            id: uid(),
            role: "assistant",
            text: response.reply,
            meta: { ...response.meta, vision: attached ? model.prefixedId : undefined },
          },
        ]);
      }
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-[62vh] min-h-0 flex-col">
      <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="min-w-0 space-y-1.5 text-xs text-muted-foreground">
          <span>{t("Provider or combo", "Provedor ou combo")}</span>
          <Select
            aria-label={t("Provider or combo", "Provedor ou combo")}
            value={source}
            disabled={sending}
            onChange={(e) => {
              setSource(e.target.value);
              setTarget("");
            }}
          >
            <optgroup label={t("Providers", "Provedores")}>
              {data.providers
                .filter((p) => !p.blocked && sourceAllowed(data, `provider:${p.id}`))
                .map((p) => (
                  <option key={p.id} value={`provider:${p.id}`}>
                    {p.name}
                  </option>
                ))}
            </optgroup>
            <optgroup label="Combos">
              {data.combos
                .filter((c) => c.active && sourceAllowed(data, `combo:${c.id}`))
                .map((c) => (
                  <option key={c.id} value={`combo:${c.id}`}>
                    {c.name}
                  </option>
                ))}
            </optgroup>
          </Select>
        </label>
        <label className="min-w-0 space-y-1.5 text-xs text-muted-foreground">
          <span>{t("Model", "Modelo")}</span>
          <Select
            aria-label={t("Model", "Modelo")}
            value={selectedModel?.prefixedId ?? ""}
            disabled={sending || availableModels.length === 0}
            onChange={(e) => setTarget(e.target.value)}
          >
            {!selectedModel && (
              <option value="">{t("No available models", "Nenhum modelo disponível")}</option>
            )}
            {availableModels.map((m) => (
              <option key={m.id} value={m.prefixedId} disabled={m.quarantined}>
                {m.prefixedId}
                {m.quarantined ? t(" · quarantined", " · em quarentena") : ""}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Badge tone="success">{t("Live provider call", "Chamada real ao provedor")}</Badge>
        <Btn
          size="sm"
          variant="ghost"
          className="ml-auto"
          disabled={sending}
          aria-label={t("Clear chat", "Limpar conversa")}
          title={t("Clear chat", "Limpar conversa")}
          onClick={() => setMsgs([])}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Btn>
      </div>
      <div className="min-h-24 flex-1 space-y-3 overflow-y-auto rounded-2xl border border-border bg-muted/30 p-4">
        {msgs.length === 0 && (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            {t("New conversation", "Nova conversa")}
          </div>
        )}
        {msgs.map((m) => (
          <motion.div
            key={m.id}
            initial={{ opacity: 0, y: 12, rotateX: -20 }}
            animate={{ opacity: 1, y: 0, rotateX: 0 }}
            className={m.role === "user" ? "ml-auto max-w-[80%]" : "max-w-[85%]"}
          >
            <div
              className={
                m.role === "user"
                  ? "rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground"
                  : "rounded-2xl rounded-bl-sm bg-card px-4 py-2.5 text-sm"
              }
            >
              {m.image && <img src={m.image} alt="" className="mb-2 max-h-40 rounded-lg" />}
              {m.text}
            </div>
            {m.meta && (
              <div className="mt-1 flex flex-wrap gap-1 font-mono text-[10px] text-muted-foreground">
                <Badge>{m.meta.model}</Badge>
                <Badge>{m.meta.latency}ms</Badge>
                <Badge>
                  {m.meta.tin}↑ {m.meta.tout}↓
                </Badge>
                {m.meta.vision && <Badge tone="warning">vision:{m.meta.vision}</Badge>}
              </div>
            )}
          </motion.div>
        ))}
        {sending && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="inline-block h-4 w-1.5 animate-pulse bg-foreground align-middle" />
            {t("Waiting for provider…", "Aguardando o provedor…")}
          </div>
        )}
        <div ref={endRef} />
      </div>
      {image && (
        <div className="relative mt-2 w-fit">
          <img src={image} alt="" className="h-16 rounded-lg" />
          <Btn
            aria-label={t("Remove image", "Remover imagem")}
            variant="danger"
            size="sm"
            onClick={() => setImage(undefined)}
            className="absolute -right-2 -top-2 h-6 w-6 rounded-full p-0"
          >
            <X className="h-3 w-3" />
          </Btn>
        </div>
      )}
      <div className="mt-3 flex gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              const r = new FileReader();
              r.onload = () => setImage(String(r.result));
              r.readAsDataURL(f);
            }
            e.target.value = "";
          }}
        />
        <Btn variant="ghost" aria-label="attach" onClick={() => fileRef.current?.click()}>
          <ImagePlus className="h-4 w-4" />
        </Btn>
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void send();
          }}
          placeholder={t("Type a message…", "Digite uma mensagem…")}
        />
        <Btn
          onClick={() => void send()}
          aria-label={t("Send", "Enviar")}
          title={t("Send", "Enviar")}
          disabled={sending || !input.trim() || !selectedModel || selectedModel.quarantined}
        >
          <Send className="h-4 w-4" />
        </Btn>
      </div>
    </div>
  );
}
