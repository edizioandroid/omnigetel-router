import {
  Copy,
  Download,
  Eraser,
  Globe,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  Zap,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge, Btn, Card, Empty, SectionTitle, Table, Td, Th } from "@/components/metro-ui";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { errorMessage } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useStore, type Data } from "@/lib/store";

function Kpi({ label, value, i }: { label: string; value: string; i: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20, rotateX: -40 }}
      animate={{ opacity: 1, y: 0, rotateX: 0 }}
      transition={{ delay: 0.3 + i * 0.06 }}
    >
      <Card>
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</div>
        <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      </Card>
    </motion.div>
  );
}

export function DashboardBoxer() {
  const { data } = useStore();
  const { t, locale } = useI18n();
  const [origin, setOrigin] = useOrigin();
  const logs = data.logs;
  const tin = logs.reduce((a, l) => a + l.tin, 0),
    tout = logs.reduce((a, l) => a + l.tout, 0);
  const lat = logs.length ? Math.round(logs.reduce((a, l) => a + l.latency, 0) / logs.length) : 0;
  const fb = logs.length
    ? Math.round((logs.filter((l) => l.status === "fallback").length / logs.length) * 100)
    : 0;
  // Estimate derived strictly from recorded token usage (no fabricated traffic).
  const saved = (tin * 0.0000025 * 0.4 + tout * 0.00001 * 0.4).toFixed(2);
  const endpoint = origin ? `${origin}/v1` : "";
  const byProv = data.providers.map((p) => ({
    p,
    n: logs.filter((l) => l.model.startsWith(p.prefix + "-")).length,
  }));
  const maxN = Math.max(1, ...byProv.map((b) => b.n));
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi
          i={0}
          label={t("Requests", "Requisições")}
          value={logs.length.toLocaleString(locale)}
        />
        <Kpi
          i={1}
          label="Tokens In/Out"
          value={`${(tin / 1000).toFixed(1)}k / ${(tout / 1000).toFixed(1)}k`}
        />
        <Kpi i={2} label={t("Avg latency", "Latência média")} value={`${lat} ms`} />
        <Kpi i={3} label={t("Fallback rate", "Taxa de fallback")} value={`${fb}%`} />
        <Kpi i={4} label={t("Est. savings", "Economia estimada")} value={`$${saved}`} />
      </div>
      <div className="flex items-center justify-between pt-2">
        <SectionTitle>
          {t("Gateway Endpoints (OpenAI & Anthropic)", "Endpoints do Gateway (OpenAI & Anthropic)")}
        </SectionTitle>
        <Badge tone="success">{t("Dual Compatibility", "Compatibilidade Dupla")}</Badge>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {/* Endpoint Compatível com OpenAI */}
        <Card className="space-y-3 border-primary/40 hover:border-primary transition-colors bg-card/90">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <span className="font-semibold text-sm">OpenAI Compatible</span>
            </div>
            <Badge tone="primary">/v1/chat/completions</Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {t(
              "Use with Cursor, Kilo Code, Roo Code, LibreChat, NextChat, OpenAI SDK, etc.",
              "Para Cursor, Kilo Code, Roo Code, LibreChat, NextChat, SDK OpenAI, etc.",
            )}
          </p>
          <div className="space-y-2 font-mono text-xs">
            <div>
              <div className="text-[10px] text-muted-foreground uppercase font-sans font-semibold mb-1">
                Base URL
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-2.5 py-1.5">
                <span className="flex-1 truncate select-all">{origin ? `${origin}/v1` : "…"}</span>
                <Btn
                  size="sm"
                  variant="ghost"
                  disabled={!origin}
                  title={t("Copy Base URL", "Copiar Base URL")}
                  onClick={() => {
                    void navigator.clipboard?.writeText(`${origin}/v1`);
                    toast.success(t("OpenAI Base URL copied", "Base URL OpenAI copiada!"));
                  }}
                >
                  <Copy className="h-3 w-3" />
                  <span className="text-[11px]">{t("Copy", "Copiar")}</span>
                </Btn>
              </div>
            </div>

            <div>
              <div className="text-[10px] text-muted-foreground uppercase font-sans font-semibold mb-1">
                Direct Endpoint
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-2.5 py-1.5">
                <span className="flex-1 truncate select-all">
                  {origin ? `${origin}/v1/chat/completions` : "…"}
                </span>
                <Btn
                  size="sm"
                  variant="ghost"
                  disabled={!origin}
                  title={t("Copy Full Endpoint", "Copiar Endpoint Completo")}
                  onClick={() => {
                    void navigator.clipboard?.writeText(`${origin}/v1/chat/completions`);
                    toast.success(
                      t("Full endpoint copied", "Endpoint /v1/chat/completions copiado!"),
                    );
                  }}
                >
                  <Copy className="h-3 w-3" />
                  <span className="text-[11px]">{t("Copy", "Copiar")}</span>
                </Btn>
              </div>
            </div>

            <div className="text-[11px] text-muted-foreground pt-0.5 flex flex-wrap items-center gap-1 font-sans">
              <span className="font-semibold text-foreground">Header:</span>
              <code className="bg-muted px-1.5 py-0.5 rounded text-[11px] font-mono text-primary">
                Authorization: Bearer &lt;sua-chave&gt;
              </code>
            </div>
          </div>
        </Card>

        {/* Endpoint Compatível com Anthropic */}
        <Card className="space-y-3 border-amber-500/40 hover:border-amber-500 transition-colors bg-card/90">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-amber-500" />
              <span className="font-semibold text-sm">Anthropic Compatible</span>
            </div>
            <Badge tone="warning">/v1/messages</Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {t(
              "Use with Claude Code, Cline, Roo Code, Kilo Code, Claude Dev, Anthropic SDK, etc.",
              "Para Claude Code, Cline, Roo Code, Kilo Code, Claude Dev, SDK Anthropic, etc.",
            )}
          </p>
          <div className="space-y-2 font-mono text-xs">
            <div>
              <div className="text-[10px] text-muted-foreground uppercase font-sans font-semibold mb-1">
                Base URL
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-2.5 py-1.5">
                <span className="flex-1 truncate select-all">{origin || "…"}</span>
                <Btn
                  size="sm"
                  variant="ghost"
                  disabled={!origin}
                  title={t("Copy Base URL", "Copiar Base URL")}
                  onClick={() => {
                    void navigator.clipboard?.writeText(origin);
                    toast.success(t("Anthropic Base URL copied", "Base URL Anthropic copiada!"));
                  }}
                >
                  <Copy className="h-3 w-3" />
                  <span className="text-[11px]">{t("Copy", "Copiar")}</span>
                </Btn>
              </div>
            </div>

            <div>
              <div className="text-[10px] text-muted-foreground uppercase font-sans font-semibold mb-1">
                Direct Endpoint
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-2.5 py-1.5">
                <span className="flex-1 truncate select-all">
                  {origin ? `${origin}/v1/messages` : "…"}
                </span>
                <Btn
                  size="sm"
                  variant="ghost"
                  disabled={!origin}
                  title={t("Copy Full Endpoint", "Copiar Endpoint Completo")}
                  onClick={() => {
                    void navigator.clipboard?.writeText(`${origin}/v1/messages`);
                    toast.success(t("Full endpoint copied", "Endpoint /v1/messages copiado!"));
                  }}
                >
                  <Copy className="h-3 w-3" />
                  <span className="text-[11px]">{t("Copy", "Copiar")}</span>
                </Btn>
              </div>
            </div>

            <div className="text-[11px] text-muted-foreground pt-0.5 flex flex-wrap items-center gap-1 font-sans">
              <span className="font-semibold text-foreground">Header:</span>
              <code className="bg-muted px-1.5 py-0.5 rounded text-[11px] font-mono text-amber-500">
                x-api-key: &lt;sua-chave&gt;
              </code>
            </div>
          </div>
        </Card>
      </div>
      <SectionTitle>{t("Traffic by provider", "Tráfego por provedor")}</SectionTitle>
      {byProv.length === 0 ? (
        <Empty>
          {t(
            "No providers registered yet. Add providers in the Catalog to see traffic.",
            "Nenhum provedor cadastrado. Adicione provedores no Catálogo para ver o tráfego.",
          )}
        </Empty>
      ) : (
        <Card className="space-y-2">
          {byProv.map(({ p, n }, i) => (
            <div key={p.id} className="flex items-center gap-3 text-sm">
              <span className="w-24 truncate">{p.name}</span>
              <div className="h-3 flex-1 overflow-hidden rounded-full bg-muted">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-chart-1 to-chart-3"
                  initial={{ width: 0 }}
                  animate={{ width: `${(n / maxN) * 100}%` }}
                  transition={{ delay: 0.4 + i * 0.08, duration: 0.7 }}
                />
              </div>
              <span className="w-8 text-right tabular-nums text-muted-foreground">{n}</span>
            </div>
          ))}
        </Card>
      )}
      <SectionTitle>{t("Recent requests", "Requisições recentes")}</SectionTitle>
      {logs.length === 0 ? (
        <Empty>
          {t(
            "No requests recorded yet. Logs appear here after real /v1 or playground calls.",
            "Nenhuma requisição registrada. Os logs aparecem após chamadas reais ao /v1 ou ao playground.",
          )}
        </Empty>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>{t("Time", "Hora")}</Th>
              <Th>Model</Th>
              <Th>Status</Th>
              <Th>{t("Latency", "Latência")}</Th>
              <Th>Flags</Th>
            </tr>
          </thead>
          <tbody>
            {logs.slice(0, 10).map((l) => (
              <tr key={l.id}>
                <Td className="text-muted-foreground">
                  {new Date(l.ts).toLocaleTimeString(locale)}
                </Td>
                <Td className="font-mono text-xs">{l.model}</Td>
                <Td>
                  <Badge
                    tone={
                      l.status === "ok" ? "success" : l.status === "fallback" ? "warning" : "danger"
                    }
                  >
                    {l.status}
                  </Badge>
                </Td>
                <Td className="tabular-nums">{l.latency} ms</Td>
                <Td className="space-x-1">
                  {l.smart && <Badge tone="primary">Smart Mode</Badge>}
                  {l.vision && <Badge tone="warning">Vision Bridge</Badge>}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}

function useOrigin() {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  return [origin, setOrigin] as const;
}

export function MetricsBoxer() {
  const { data, update } = useStore();
  const { t, locale } = useI18n();
  const [confirmClean, setConfirmClean] = useState<null | "failures" | "logs" | "audit" | "all">(
    null,
  );

  const providerOf = (prefixedId: string) => {
    const model = data.models.find((m) => m.prefixedId === prefixedId);
    if (!model) return t("Unregistered", "Não cadastrado");
    const provider = data.providers.find((p) => p.id === model.providerId);
    return provider?.name ?? model.providerId.toUpperCase();
  };

  const failureLogs = data.logs.filter((l) => l.status === "error");

  const cleanMetrics = (kind: NonNullable<typeof confirmClean>) => {
    update(
      (d) => ({
        ...d,
        logs:
          kind === "failures"
            ? d.logs.filter((l) => l.status !== "error")
            : kind === "logs" || kind === "all"
              ? []
              : d.logs,
        audit: kind === "audit" || kind === "all" ? [] : d.audit,
      }),
      `Cleaned metrics: ${kind}`,
    );
    toast.success(t("Metrics cleaned", "Métricas limpas"));
  };

  const cleanLabels = {
    failures: t("Clear failures", "Limpar falhas"),
    logs: t("Clear requests", "Limpar requisições"),
    audit: t("Clear audit", "Limpar auditoria"),
    all: t("Clear all metrics", "Limpar tudo"),
  };

  return (
    <div>
      <SectionTitle>{t("Metrics cleaner", "Limpador de métricas")}</SectionTitle>
      <Card className="mb-4 space-y-3">
        <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
          <Badge>
            {t("Requests", "Requisições")}: {data.logs.length}
          </Badge>
          <Badge tone={failureLogs.length ? "danger" : "success"}>
            {t("Failures", "Falhas")}: {failureLogs.length}
          </Badge>
          <Badge>
            {t("Audit", "Auditoria")}: {data.audit.length}
          </Badge>
          <Badge tone="success">
            {t("Compressor saved", "Compressor economizou")}:{" "}
            {(data.settings.tokenSaverStats?.saved ?? 0).toLocaleString(locale)}{" "}
            {t("tokens", "tokens")}
          </Badge>
          <Badge>
            {t("Compressed requests", "Pedidos comprimidos")}:{" "}
            {data.settings.tokenSaverStats?.requests ?? 0}
          </Badge>
          <Badge>
            {t("Last saving", "Última economia")}:{" "}
            {(data.settings.tokenSaverStats?.lastSaved ?? 0).toLocaleString(locale)}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          {t(
            "Clears only metrics history. Providers, models, combos and keys are not touched.",
            "Limpa só o histórico de métricas. Provedores, modelos, combos e chaves não são mexidos.",
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <Btn
            size="sm"
            variant="ghost"
            disabled={!failureLogs.length}
            onClick={() => setConfirmClean("failures")}
          >
            <Eraser className="h-4 w-4" />
            {cleanLabels.failures}
          </Btn>
          <Btn
            size="sm"
            variant="ghost"
            disabled={!data.logs.length}
            onClick={() => setConfirmClean("logs")}
          >
            <Eraser className="h-4 w-4" />
            {cleanLabels.logs}
          </Btn>
          <Btn
            size="sm"
            variant="ghost"
            disabled={!data.audit.length}
            onClick={() => setConfirmClean("audit")}
          >
            <Eraser className="h-4 w-4" />
            {cleanLabels.audit}
          </Btn>
          <Btn
            size="sm"
            variant="danger"
            disabled={!data.logs.length && !data.audit.length}
            onClick={() => setConfirmClean("all")}
          >
            <Trash2 className="h-4 w-4" />
            {cleanLabels.all}
          </Btn>
        </div>
      </Card>

      <SectionTitle>
        {t("Provider & Model Health Monitor", "Monitor de Falhas de Provedores & Modelos")}
      </SectionTitle>
      {failureLogs.length === 0 ? (
        <Card className="flex items-center gap-3 border-success/30 bg-success/10 text-sm text-success">
          <Zap className="h-5 w-5" />
          <div>
            <div className="font-semibold">
              {t("No failed requests recorded", "Nenhuma falha registrada")}
            </div>
            <div className="text-xs text-muted-foreground">
              {t(
                "Failures from real provider calls appear here with their timestamp and latency.",
                "Falhas de chamadas reais aparecem aqui com horário e latência.",
              )}
            </div>
          </div>
        </Card>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {failureLogs.slice(0, 6).map((log) => (
            <motion.div
              key={log.id}
              layout
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
            >
              <Card className="space-y-1.5 border-destructive/40 bg-card">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">{providerOf(log.model)}</span>
                  <Badge tone="danger">{t("Failed request", "Requisição falhou")}</Badge>
                </div>
                <div className="font-mono text-xs text-muted-foreground">{log.model}</div>
                <div className="flex items-center justify-between pt-1 text-[11px] text-muted-foreground">
                  <span>{new Date(log.ts).toLocaleTimeString(locale)}</span>
                  <span>{log.latency} ms</span>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}

      <SectionTitle>{t("Audit trail", "Trilha de auditoria")}</SectionTitle>
      {data.audit.length === 0 ? (
        <Empty>{t("No audited actions yet.", "Nenhuma ação auditada ainda.")}</Empty>
      ) : (
        <div className="space-y-1.5">
          {data.audit.slice(0, 30).map((a) => (
            <div key={a.id} className="flex gap-3 rounded-xl bg-muted/40 px-3 py-2 text-sm">
              <span className="shrink-0 font-mono text-xs text-muted-foreground">
                {new Date(a.ts).toLocaleString(locale)}
              </span>
              <span>{a.action}</span>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={confirmClean !== null}
        onOpenChange={(open) => !open && setConfirmClean(null)}
        title={confirmClean ? cleanLabels[confirmClean] : ""}
        description={t(
          "This removes the selected metrics history permanently. Providers, models, combos and keys stay untouched.",
          "Isso remove o histórico de métricas escolhido de forma permanente. Provedores, modelos, combos e chaves ficam intocados.",
        )}
        confirmLabel={t("Clear", "Limpar")}
        onConfirm={() => confirmClean && cleanMetrics(confirmClean)}
      />
    </div>
  );
}

export function BackupBoxer() {
  const { data, replace, reset } = useStore();
  const { t } = useI18n();
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmPurge, setConfirmPurge] = useState(false);
  const exportJson = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `omnigetel-backup-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast.success(t("Backup exported", "Backup exportado"));
  };
  const importJson = async (f: File) => {
    try {
      const d = JSON.parse(await f.text()) as Data;
      if (!Array.isArray(d.providers) || !Array.isArray(d.models) || !d.settings)
        throw new Error("shape");
      await replace(d);
      toast.success(t("Backup restored", "Backup restaurado"));
    } catch (cause) {
      toast.error(
        errorMessage(cause) === "shape"
          ? t("Invalid backup file", "Arquivo de backup inválido")
          : errorMessage(cause),
      );
    }
  };
  const purge = async () => {
    try {
      await reset();
    } catch (cause) {
      toast.error(errorMessage(cause));
    }
  };
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Card className="space-y-3">
        <Download className="h-6 w-6 text-primary" />
        <div className="font-semibold">{t("Export", "Exportar")}</div>
        <p className="text-sm text-muted-foreground">
          {t("Download the full state as JSON.", "Baixe todo o estado em JSON.")}
        </p>
        <Btn onClick={exportJson}>{t("Download JSON", "Baixar JSON")}</Btn>
      </Card>
      <Card className="space-y-3">
        <Upload className="h-6 w-6 text-success" />
        <div className="font-semibold">{t("Restore", "Restaurar")}</div>
        <p className="text-sm text-muted-foreground">
          {t("Load a previously exported file.", "Carregue um arquivo exportado.")}
        </p>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void importJson(file);
            e.target.value = "";
          }}
        />
        <Btn variant="success" onClick={() => fileRef.current?.click()}>
          {t("Choose file", "Escolher arquivo")}
        </Btn>
      </Card>
      <Card className="space-y-3">
        <RotateCcw className="h-6 w-6 text-destructive" />
        <div className="font-semibold">
          {t("Purge operational data", "Limpar dados operacionais")}
        </div>
        <p className="text-sm text-muted-foreground">
          {t(
            "Remove all providers, models, keys, logs and settings. Accounts are kept.",
            "Remove provedores, modelos, chaves, logs e configurações. As contas são mantidas.",
          )}
        </p>
        <Btn variant="danger" onClick={() => setConfirmPurge(true)}>
          {t("Purge", "Limpar")}
        </Btn>
      </Card>

      <ConfirmDialog
        open={confirmPurge}
        onOpenChange={setConfirmPurge}
        title={t("Purge Operational Data", "Limpar Dados Operacionais")}
        description={t(
          "Remove all providers, models, keys, logs and settings permanently. Accounts are kept.",
          "Remove provedores, modelos, chaves, logs e configurações permanentemente. As contas são mantidas.",
        )}
        confirmLabel={t("Purge Everything", "Limpar Tudo")}
        onConfirm={() => void purge()}
      />
    </div>
  );
}
