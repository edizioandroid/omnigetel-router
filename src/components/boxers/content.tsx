import { motion } from "motion/react";
import { FileUp, RotateCcw, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Badge, Btn, Card, Empty, Select, Table, Td, Th, Toggle } from "@/components/metro-ui";
import { useI18n } from "@/lib/i18n";
import { uid, useStore } from "@/lib/store";

export function KnowledgeBoxer() {
  const { data, update } = useStore();
  const { t } = useI18n();
  const ref = useRef<HTMLInputElement>(null);
  const add = async (files: FileList) => {
    const items = await Promise.all(
      Array.from(files)
        .filter((f) => f.name.endsWith(".md"))
        .map(async (f) => ({
          id: uid(),
          name: f.name,
          size: f.size,
          content: await f.text(),
          combos: [] as string[],
        })),
    );
    if (!items.length) {
      toast.error(t("Only .md files", "Apenas arquivos .md"));
      return;
    }
    update(
      (d) => ({ ...d, knowledge: [...d.knowledge, ...items] }),
      `Uploaded ${items.length} knowledge file(s)`,
    );
    toast.success(t("Uploaded", "Enviado"));
  };
  return (
    <div>
      <input
        ref={ref}
        type="file"
        accept=".md,text/markdown"
        multiple
        hidden
        onChange={(e) => e.target.files && add(e.target.files)}
      />
      <button
        onClick={() => ref.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          add(e.dataTransfer.files);
        }}
        className="mb-5 flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-border p-8 text-sm text-muted-foreground transition hover:border-primary hover:text-foreground"
      >
        <FileUp className="h-8 w-8" />
        {t("Drop .md files or click to upload", "Solte arquivos .md ou clique para enviar")}
      </button>
      {data.knowledge.length === 0 ? (
        <Empty>
          {t("No knowledge files registered.", "Nenhum arquivo de conhecimento registrado.")}
        </Empty>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>File</Th>
              <Th>Size</Th>
              <Th>Linked combos</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {data.knowledge.map((k) => (
              <tr key={k.id}>
                <Td className="font-mono text-xs">{k.name}</Td>
                <Td>{(k.size / 1024).toFixed(1)} KB</Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    {k.combos.map((c) => (
                      <Badge key={c} tone="primary">
                        {c}
                      </Badge>
                    ))}
                  </div>
                  <Select
                    value=""
                    className="mt-1 h-8 text-xs"
                    onChange={(e) =>
                      e.target.value &&
                      update((d) => ({
                        ...d,
                        knowledge: d.knowledge.map((x) =>
                          x.id === k.id ? { ...x, combos: [...x.combos, e.target.value] } : x,
                        ),
                      }))
                    }
                  >
                    <option value="">{t("+ link combo", "+ vincular combo")}</option>
                    {data.combos
                      .filter((c) => !k.combos.includes(c.name))
                      .map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                  </Select>
                </Td>
                <Td>
                  <button
                    aria-label="delete"
                    onClick={() =>
                      update(
                        (d) => ({ ...d, knowledge: d.knowledge.filter((x) => x.id !== k.id) }),
                        `Deleted ${k.name}`,
                      )
                    }
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                  </button>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}

export function MemoryBoxer() {
  const { data, update } = useStore();
  const { t } = useI18n();
  const [turns, setTurns] = useState(40);
  const native = 8192;
  const full = turns * 820;
  const kept = Math.min(full, native - data.settings.reserve);
  const saved = Math.max(0, full - kept);
  const set = (p: Partial<typeof data.settings>) =>
    update((d) => ({ ...d, settings: { ...d.settings, ...p } }));
  return (
    <div>
      <Card className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-semibold">
            {t("Extended context (sliding window)", "Contexto estendido (janela deslizante)")}
          </div>
          <div className="text-xs text-muted-foreground">
            {t(
              "Old turns are condensed into an anchor summary; the system prompt and last 2–4 turns stay intact. Tool calls are never split.",
              "Turnos antigos viram um resumo âncora; o prompt de sistema e os últimos 2–4 turnos ficam intactos. Chamadas de ferramentas nunca são cortadas.",
            )}
          </div>
        </div>
        <Toggle checked={data.settings.memory} onChange={(v) => set({ memory: v })} />
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-3">
          <div className="text-sm">
            {t("Conversation turns", "Turnos da conversa")}: <b>{turns}</b>
          </div>
          <input
            type="range"
            min={4}
            max={120}
            value={turns}
            onChange={(e) => setTurns(+e.target.value)}
            className="w-full accent-primary"
          />
          <div className="text-sm">
            {t("Output token reserve", "Reserva de tokens de saída")}:{" "}
            <b>{data.settings.reserve}</b>
          </div>
          <input
            type="range"
            min={256}
            max={4096}
            step={128}
            value={data.settings.reserve}
            onChange={(e) => set({ reserve: +e.target.value })}
            className="w-full accent-primary"
          />
          <Btn
            variant="ghost"
            onClick={() => {
              setTurns(4);
              toast.success(t("Conversation memory reset", "Memória da conversa redefinida"));
            }}
          >
            <RotateCcw className="h-4 w-4" />
            {t("Reset memory", "Resetar memória")}
          </Btn>
        </Card>
        <Card className="space-y-4">
          {[
            { l: t("Raw history", "Histórico bruto"), v: full, c: "bg-destructive" },
            { l: t("Sent to 8K model", "Enviado ao modelo 8K"), v: kept, c: "bg-success" },
          ].map((b) => (
            <div key={b.l}>
              <div className="mb-1 flex justify-between text-xs">
                <span>{b.l}</span>
                <span className="tabular-nums">{b.v.toLocaleString()} tok</span>
              </div>
              <div className="h-4 overflow-hidden rounded-full bg-muted">
                <motion.div
                  className={`h-full ${b.c}`}
                  animate={{ width: `${Math.min(100, (b.v / Math.max(full, native)) * 100)}%` }}
                />
              </div>
            </div>
          ))}
          <div className="rounded-xl bg-success/10 p-3 text-sm text-success">
            {t("Tokens saved", "Tokens economizados")}: <b>{saved.toLocaleString()}</b>
          </div>
          <p className="text-xs text-muted-foreground">
            {t(
              "An 8K model never gets a native 32K window — continuity comes from external memory management.",
              "Um modelo 8K nunca terá janela nativa de 32K — a continuidade vem do gerenciamento externo de memória.",
            )}
          </p>
        </Card>
      </div>
    </div>
  );
}
