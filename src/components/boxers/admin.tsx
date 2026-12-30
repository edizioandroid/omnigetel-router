import {
  Copy,
  Database,
  Eye,
  FileText,
  Globe,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Trash2,
  UserPlus,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Badge,
  Btn,
  Card,
  Input,
  Select,
  SectionTitle,
  Table,
  Td,
  Th,
  Toggle,
} from "@/components/metro-ui";
import { currentOperator, keyExpired, visibleKeys } from "@/lib/access";
import { errorMessage } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useStore, type Operator } from "@/lib/store";
import { RoutingSettings } from "./routing-settings";

function AccessPicker({
  mode,
  combos,
  onChange,
}: {
  mode: "all" | "combos";
  combos: string[];
  onChange: (mode: "all" | "combos", combos: string[]) => void;
}) {
  const { data } = useStore();
  const { t } = useI18n();
  return (
    <div className="space-y-2">
      <Select
        aria-label={t("Model access", "Acesso aos modelos")}
        value={mode}
        onChange={(e) => onChange(e.target.value === "combos" ? "combos" : "all", combos)}
      >
        <option value="all">{t("All models and combos", "Todos os modelos e combos")}</option>
        <option value="combos">{t("Selected combos only", "Somente combos selecionados")}</option>
      </Select>
      {mode === "combos" && (
        <div className="flex flex-wrap gap-2">
          {data.combos.map((c) => (
            <label key={c.id} className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={combos.includes(c.name)}
                onChange={(e) =>
                  onChange(
                    mode,
                    e.target.checked ? [...combos, c.name] : combos.filter((n) => n !== c.name),
                  )
                }
              />
              {c.name}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

function CredentialsPanel() {
  const { session, changeCredentials } = useStore();
  const { t } = useI18n();
  const [username, setUsername] = useState(session?.username ?? "");
  const [name, setName] = useState(session?.name ?? "");
  const [email, setEmail] = useState(session?.email ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setUsername(session?.username ?? "");
    setName(session?.name ?? "");
    setEmail(session?.email ?? "");
  }, [session]);

  const save = async () => {
    if (!currentPassword) {
      toast.error(t("Enter your current password", "Informe a senha atual"));
      return;
    }
    if (username.trim().length < 3) {
      toast.error(
        t("Username must have at least 3 characters", "O usuário deve ter ao menos 3 caracteres"),
      );
      return;
    }
    if (newPassword && newPassword.length < 8) {
      toast.error(
        t("Password must have at least 8 characters", "A senha deve ter ao menos 8 caracteres"),
      );
      return;
    }
    if (newPassword && newPassword !== confirmPassword) {
      toast.error(t("Passwords do not match", "As senhas não coincidem"));
      return;
    }
    setBusy(true);
    try {
      await changeCredentials({
        currentPassword,
        newUsername: username.trim() !== session?.username ? username.trim() : undefined,
        newPassword: newPassword || undefined,
        name,
        email,
      });
      toast.success(t("Credentials updated", "Credenciais atualizadas"));
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-4">
      <SectionTitle>
        {t("Account credentials", "Credenciais da conta")}{" "}
        <Badge tone="success">
          <ShieldCheck className="h-3 w-3" />
          {t("Server-side", "No servidor")}
        </Badge>
      </SectionTitle>
      <Card className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs text-muted-foreground">
            {t("Username", "Usuário")}
            <Input
              aria-label={t("Username", "Usuário")}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
            />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            {t("Display name", "Nome de exibição")}
            <Input
              aria-label={t("Display name", "Nome de exibição")}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            Email
            <Input
              aria-label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@company.com"
            />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            {t("Current password", "Senha atual")}
            <Input
              aria-label={t("Current password", "Senha atual")}
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
            />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            {t("New password (optional)", "Nova senha (opcional)")}
            <Input
              aria-label={t("New password (optional)", "Nova senha (opcional)")}
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
            />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            {t("Confirm new password", "Confirmar nova senha")}
            <Input
              aria-label={t("Confirm new password", "Confirmar nova senha")}
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Btn disabled={busy || !currentPassword} onClick={() => void save()}>
            <ShieldCheck className="h-4 w-4" />
            {t("Save credentials", "Salvar credenciais")}
          </Btn>
          <span className="text-xs text-muted-foreground">
            {t(
              "Changing credentials signs out other sessions.",
              "Alterar as credenciais encerra as outras sessões.",
            )}
          </span>
        </div>
      </Card>
    </div>
  );
}

function KeysPanel() {
  const { data, update, session, createKey, regenerateKey, revokeKey } = useStore();
  const { t, locale } = useI18n();
  const operator = currentOperator(data);
  const admin = session?.active === true && session.role === "admin";
  const [name, setName] = useState("");
  const [owner, setOwner] = useState("");
  const [expiry, setExpiry] = useState("");
  const [scope, setScope] = useState<string[]>([]);
  const [accessMode, setAccessMode] = useState<"all" | "combos">("all");
  const create = async () => {
    if (!admin) return;
    const ownerId = owner || operator?.id || session?.id;
    if (!ownerId) return;
    try {
      const issued = await createKey({
        name: name.trim() || "Router key",
        ownerId,
        expiresAt: expiry ? new Date(expiry).getTime() : null,
        accessMode,
        combos: scope,
      });
      toast.success(t("Gateway key created", "Chave de gateway criada"));
      if (issued) await navigator.clipboard?.writeText(issued).catch(() => undefined);
      setName("");
      setExpiry("");
      setScope([]);
    } catch (cause) {
      toast.error(errorMessage(cause));
    }
  };
  const copy = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key);
      toast.success(t("Copied", "Copiado"));
    } catch {
      toast.error(t("Clipboard unavailable", "Área de transferência indisponível"));
    }
  };
  const regenerate = async (id: string) => {
    try {
      await regenerateKey(id);
      toast.success(t("Key regenerated", "Chave regenerada"));
    } catch (cause) {
      toast.error(errorMessage(cause));
    }
  };
  const revoke = async (id: string) => {
    try {
      await revokeKey(id);
      toast.success(t("Key revoked", "Chave revogada"));
    } catch (cause) {
      toast.error(errorMessage(cause));
    }
  };
  return (
    <div>
      {admin && (
        <div className="mb-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs text-muted-foreground">
              {t("Key name", "Nome da chave")}
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              {t("User", "Usuário")}
              <Select
                value={owner || operator?.id || ""}
                onChange={(e) => setOwner(e.target.value)}
              >
                {data.users
                  .filter((u) => u.active)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
              </Select>
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              {t("Expires at (optional)", "Expira em (opcional)")}
              <Input
                type="datetime-local"
                value={expiry}
                onChange={(e) => setExpiry(e.target.value)}
              />
            </label>
            <div className="flex items-end gap-2">
              <Btn variant="ghost" onClick={() => setExpiry("")}>
                {t("No expiration", "Sem expiração")}
              </Btn>
              <Btn onClick={() => void create()}>
                <KeyRound className="h-4 w-4" />
                {t("Generate key", "Gerar chave")}
              </Btn>
            </div>
          </div>
          <AccessPicker
            mode={accessMode}
            combos={scope}
            onChange={(m, c) => {
              setAccessMode(m);
              setScope(c);
            }}
          />
        </div>
      )}
      <SectionTitle>
        {t("Gateway keys", "Chaves do gateway")}{" "}
        <Badge tone="success">{t("Active endpoint /v1", "Endpoint /v1 ativo")}</Badge>
      </SectionTitle>
      <Table>
        <thead>
          <tr>
            <Th>{t("Name / User", "Nome / Usuário")}</Th>
            <Th>Key</Th>
            <Th>Scope</Th>
            <Th>{t("Expiration", "Expiração")}</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {visibleKeys(data).map((k) => (
            <tr key={k.id}>
              <Td>
                {k.name}
                <div className="text-xs text-muted-foreground">
                  {data.users.find((u) => u.id === k.ownerId)?.name ??
                    data.users.find((u) => u.role === "admin")?.name}
                </div>
              </Td>
              <Td className="min-w-56">
                <span className="break-all font-mono text-xs">{k.key}</span>
                <div>
                  {k.revoked && <Badge tone="danger">{t("Revoked", "Revogada")}</Badge>}
                  {keyExpired(k) && <Badge tone="danger">{t("Expired", "Expirada")}</Badge>}
                </div>
              </Td>
              <Td>
                {admin ? (
                  <AccessPicker
                    mode={k.accessMode ?? (k.combos.length ? "combos" : "all")}
                    combos={k.combos}
                    onChange={(accessMode, combos) =>
                      update(
                        (d) => ({
                          ...d,
                          keys: d.keys.map((x) =>
                            x.id === k.id ? { ...x, accessMode, combos } : x,
                          ),
                        }),
                        `Changed access for gateway key ${k.name}`,
                      )
                    }
                  />
                ) : k.accessMode === "combos" || k.combos.length ? (
                  k.combos.join(", ") || t("No combos allowed", "Nenhum combo permitido")
                ) : (
                  t("All models", "Todos os modelos")
                )}
              </Td>
              <Td>
                {admin ? (
                  <Input
                    aria-label={t("Key expiration", "Expiração da chave")}
                    className="min-w-44"
                    type="datetime-local"
                    value={
                      k.expiresAt
                        ? new Date(k.expiresAt - new Date(k.expiresAt).getTimezoneOffset() * 60000)
                            .toISOString()
                            .slice(0, 16)
                        : ""
                    }
                    onChange={(e) =>
                      update(
                        (d) => ({
                          ...d,
                          keys: d.keys.map((x) =>
                            x.id === k.id
                              ? {
                                  ...x,
                                  expiresAt: e.target.value
                                    ? new Date(e.target.value).getTime()
                                    : null,
                                }
                              : x,
                          ),
                        }),
                        `Changed expiry for key ${k.name}`,
                      )
                    }
                  />
                ) : k.expiresAt ? (
                  new Date(k.expiresAt).toLocaleString(locale)
                ) : (
                  t("Never", "Nunca")
                )}
              </Td>
              <Td>
                <div className="flex gap-1">
                  <Btn
                    size="sm"
                    variant="ghost"
                    aria-label={t("Copy key", "Copiar chave")}
                    title={t("Copy key", "Copiar chave")}
                    onClick={() => void copy(k.key)}
                  >
                    <Copy className="h-4 w-4" />
                  </Btn>
                  {!k.revoked && operator?.active && (
                    <Btn
                      size="sm"
                      variant="ghost"
                      aria-label={t("Regenerate key", "Regenerar chave")}
                      title={t("Regenerate key", "Regenerar chave")}
                      onClick={() => void regenerate(k.id)}
                    >
                      <RefreshCw className="h-4 w-4" />
                    </Btn>
                  )}
                  {admin && !k.revoked && (
                    <Btn
                      size="sm"
                      variant="ghost"
                      aria-label={t("Revoke key", "Revogar chave")}
                      title={t("Revoke key", "Revogar chave")}
                      onClick={() => void revoke(k.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Btn>
                  )}
                </div>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

export function ApiBoxer() {
  const { data } = useStore();
  const { t } = useI18n();
  const [origin, setOrigin] = useState("");
  const [format, setFormat] = useState<"openai" | "anthropic">("openai");
  const [lang, setLang] = useState<"curl" | "ts">("curl");
  useEffect(() => setOrigin(window.location.origin), []);
  const model = data.combos[0]?.name ?? data.models[0]?.prefixedId ?? "your-model";
  const base = `${origin}/v1`;
  const snippet =
    format === "openai"
      ? lang === "curl"
        ? `curl ${base}/chat/completions \\\n  -H "Authorization: Bearer YOUR_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify({ model, messages: [{ role: "user", content: "Hello" }] })}'`
        : `import OpenAI from "openai";\n\nconst client = new OpenAI({ baseURL: "${base}", apiKey: process.env.ROUTER_API_KEY });\nconst result = await client.chat.completions.create({\n  model: "${model}",\n  messages: [{ role: "user", content: "Hello" }],\n});`
      : lang === "curl"
        ? `curl ${base}/messages \\\n  -H "x-api-key: YOUR_KEY" \\\n  -H "anthropic-version: 2023-06-01" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify({ model, max_tokens: 1024, messages: [{ role: "user", content: "Hello" }] })}'`
        : `import Anthropic from "@anthropic-ai/sdk";\n\nconst client = new Anthropic({ baseURL: "${origin}", apiKey: process.env.ROUTER_API_KEY });\nconst result = await client.messages.create({\n  model: "${model}",\n  max_tokens: 1024,\n  messages: [{ role: "user", content: "Hello" }],\n});`;
  return (
    <div>
      <KeysPanel />
      <SectionTitle
        right={
          <div className="flex flex-wrap gap-1">
            {(["openai", "anthropic"] as const).map((v) => (
              <Btn
                key={v}
                size="sm"
                variant={format === v ? "primary" : "ghost"}
                onClick={() => setFormat(v)}
              >
                {v === "openai" ? "OpenAI" : "Anthropic"}
              </Btn>
            ))}
            {(["curl", "ts"] as const).map((v) => (
              <Btn
                key={v}
                size="sm"
                variant={lang === v ? "primary" : "ghost"}
                onClick={() => setLang(v)}
              >
                {v === "curl" ? "cURL" : "TypeScript"}
              </Btn>
            ))}
          </div>
        }
      >
        {t("Integration examples", "Exemplos de integração")}{" "}
        <Badge tone="success">{t("Live /v1 endpoints", "Endpoints /v1 ativos")}</Badge>
      </SectionTitle>
      <pre className="overflow-x-auto rounded-xl border border-border bg-muted/50 p-4 font-mono text-xs">
        {origin ? snippet : "…"}
      </pre>
    </div>
  );
}

export function UsersBoxer() {
  const { data, session, createUser, updateUser, deleteUser, resetUserPassword } = useStore();
  const { t } = useI18n();
  const operator = currentOperator(data);
  const admin = session?.active === true && session.role === "admin";
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Operator["role"]>("operator");
  const [accessMode, setAccessMode] = useState<"all" | "combos">("all");
  const [scope, setScope] = useState<string[]>([]);
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [resetValue, setResetValue] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(success);
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const add = () => {
    if (!admin) return;
    if (username.trim().length < 3 || password.length < 8) {
      toast.error(
        t(
          "Username (3+) and password (8+) are required",
          "Usuário (3+) e senha (8+) são obrigatórios",
        ),
      );
      return;
    }
    if (email && !/^\S+@\S+\.\S+$/.test(email)) {
      toast.error(t("Use a valid email", "Use um email válido"));
      return;
    }
    void run(
      async () => {
        await createUser({
          username: username.trim(),
          password,
          name: name.trim() || username.trim(),
          email,
          role,
          accessMode,
          combos: scope,
        });
        setName("");
        setUsername("");
        setEmail("");
        setPassword("");
        setScope([]);
      },
      t("User created", "Usuário criado"),
    );
  };

  return (
    <div>
      {admin && (
        <div className="mb-4">
          <AccessPicker
            mode={accessMode}
            combos={scope}
            onChange={(m, c) => {
              setAccessMode(m);
              setScope(c);
            }}
          />
        </div>
      )}
      {admin && (
        <div className="mb-4 flex flex-wrap gap-2">
          <Input
            aria-label={t("Username", "Usuário")}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={t("Username", "Usuário")}
            className="min-w-36 flex-1"
          />
          <Input
            aria-label={t("Password", "Senha")}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t("Password", "Senha")}
            className="min-w-36 flex-1"
          />
          <Input
            aria-label={t("Name", "Nome")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("Name", "Nome")}
            className="min-w-36 flex-1"
          />
          <Input
            aria-label="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="email@company.com"
            className="min-w-48 flex-1"
          />
          <Select
            value={role}
            onChange={(e) => setRole(e.target.value as Operator["role"])}
            className="w-36"
          >
            <option value="admin">Admin</option>
            <option value="operator">Operator</option>
            <option value="viewer">Viewer</option>
          </Select>
          <Btn disabled={busy} onClick={add}>
            <UserPlus className="h-4 w-4" />
            {t("Add", "Adicionar")}
          </Btn>
        </div>
      )}
      <Table>
        <thead>
          <tr>
            <Th>{t("Name", "Nome")}</Th>
            <Th>Email</Th>
            <Th>{t("Role", "Papel")}</Th>
            <Th>Status</Th>
            <Th>{t("Access", "Acesso")}</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {data.users
            .filter((u) => admin || u.id === operator?.id)
            .map((u) => (
              <tr key={u.id}>
                <Td>
                  {u.name}
                  <div className="text-xs text-muted-foreground">{u.username ?? "—"}</div>
                </Td>
                <Td>{u.email || "—"}</Td>
                <Td>
                  <Select
                    disabled={!admin || u.id === session?.id}
                    value={u.role}
                    onChange={(e) =>
                      void run(
                        () => updateUser(u.id, { role: e.target.value as Operator["role"] }),
                        t("Role updated", "Papel atualizado"),
                      )
                    }
                    className="h-8 w-32"
                  >
                    <option value="admin">Admin</option>
                    <option value="operator">Operator</option>
                    <option value="viewer">Viewer</option>
                  </Select>
                </Td>
                <Td>
                  {admin && u.id !== session?.id ? (
                    <Toggle
                      checked={u.active}
                      onChange={(v) =>
                        void run(
                          () => updateUser(u.id, { active: v }),
                          t("User status updated", "Status do usuário atualizado"),
                        )
                      }
                    />
                  ) : (
                    <Badge>{u.active ? t("Active", "Ativo") : t("Inactive", "Inativo")}</Badge>
                  )}
                </Td>
                <Td>
                  {admin ? (
                    <AccessPicker
                      mode={u.accessMode ?? "all"}
                      combos={u.combos ?? []}
                      onChange={(mode, combos) =>
                        void run(
                          () => updateUser(u.id, { accessMode: mode, combos }),
                          t("Access updated", "Acesso atualizado"),
                        )
                      }
                    />
                  ) : u.accessMode === "combos" ? (
                    u.combos?.join(", ") || t("No combos allowed", "Nenhum combo permitido")
                  ) : (
                    t("All models", "Todos os modelos")
                  )}
                </Td>
                <Td>
                  {admin && u.id !== session?.id && (
                    <div className="flex flex-wrap items-center gap-1">
                      {resetFor === u.id ? (
                        <>
                          <Input
                            aria-label={t("New password", "Nova senha")}
                            type="password"
                            value={resetValue}
                            onChange={(e) => setResetValue(e.target.value)}
                            placeholder={t("New password", "Nova senha")}
                            className="h-8 w-32"
                          />
                          <Btn
                            size="sm"
                            disabled={busy || resetValue.length < 8}
                            onClick={() =>
                              void run(
                                async () => {
                                  await resetUserPassword(u.id, resetValue);
                                  setResetFor(null);
                                  setResetValue("");
                                },
                                t("Password reset", "Senha redefinida"),
                              )
                            }
                          >
                            {t("Save", "Salvar")}
                          </Btn>
                        </>
                      ) : (
                        <Btn
                          size="sm"
                          variant="ghost"
                          aria-label={t("Reset password", "Redefinir senha")}
                          title={t("Reset password", "Redefinir senha")}
                          onClick={() => {
                            setResetFor(u.id);
                            setResetValue("");
                          }}
                        >
                          <KeyRound className="h-4 w-4" />
                        </Btn>
                      )}
                      <Btn
                        size="sm"
                        variant="ghost"
                        aria-label={t("Delete user", "Excluir usuário")}
                        onClick={() =>
                          void run(() => deleteUser(u.id), t("User removed", "Usuário removido"))
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Btn>
                    </div>
                  )}
                </Td>
              </tr>
            ))}
        </tbody>
      </Table>
      <div className="mt-6">
        <KeysPanel />
      </div>
    </div>
  );
}

export function SettingsBoxer() {
  const { data, update, health } = useStore();
  const { t } = useI18n();
  const s = data.settings;
  const set = (p: Partial<typeof s>, a?: string) =>
    update((d) => ({ ...d, settings: { ...d.settings, ...p } }), a);
  const [infra, setInfra] = useState<Record<string, string>>({});
  const check = async () => {
    setInfra({ database: "…", api: "…", sessions: "…" });
    const started = performance.now();
    try {
      const result = await health();
      const latency = Math.round(performance.now() - started);
      setInfra({
        database: `${result.database.journalMode.toUpperCase()} · ${latency} ms`,
        api: result.api.ok ? `OK · ${latency} ms` : "error",
        sessions: `${result.sessions.active} ${t("active", "ativas")}`,
      });
    } catch (cause) {
      setInfra({ database: "error", api: errorMessage(cause), sessions: "error" });
    }
  };
  const pick = (
    label: string,
    key: "visionModel" | "ocrModel" | "searchModel",
    cap: "vision" | "ocr" | "search",
    icon: React.ReactNode,
  ) => {
    const defaultCombo =
      cap === "vision"
        ? (data.combos.find((c) => c.name === "getel-vision")?.name ??
          data.combos.find((c) => c.type === "vision")?.name ??
          "getel-vision")
        : cap === "ocr"
          ? (data.combos.find((c) => c.name === "getel-vision")?.name ??
            data.combos.find((c) => c.type === "vision" || c.type === "ocr")?.name ??
            "getel-vision")
          : (data.combos.find((c) => c.name === "getel-auto")?.name ??
            data.combos[0]?.name ??
            "getel-auto");

    const val = s[key] || defaultCombo;

    const matchingCombos = data.combos.filter((c) => {
      if (cap === "vision")
        return (
          c.type === "vision" ||
          c.models.some((id) => data.models.find((m) => m.prefixedId === id)?.caps.vision)
        );
      if (cap === "ocr")
        return (
          c.type === "ocr" ||
          c.type === "vision" ||
          c.models.some((id) => data.models.find((m) => m.prefixedId === id)?.caps.ocr)
        );
      return true;
    });

    const matchingModels = data.models.filter((m) => m.caps[cap]);
    const isCombo = data.combos.some((c) => c.name === val);
    const selectedCombo = data.combos.find((c) => c.name === val);
    const selectedModel = data.models.find((m) => m.prefixedId === val);

    const comboProvidersCount = selectedCombo
      ? new Set(
          selectedCombo.models
            .map((id) => data.models.find((m) => m.prefixedId === id)?.providerId)
            .filter(Boolean),
        ).size
      : 0;

    return (
      <Card className="flex flex-col justify-between space-y-3 p-4 border-border/80 bg-card/90 shadow-sm transition hover:border-primary/40">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-2">
            <div className="flex items-center gap-2">
              {icon}
              <span className="font-semibold text-sm text-foreground">{label}</span>
            </div>
            {isCombo ? (
              <Badge
                tone="success"
                className="gap-1 text-[10px] uppercase font-bold tracking-wider"
              >
                <Zap className="h-3 w-3" />
                {t("Combo (Default)", "Combo (Padrão)")}
              </Badge>
            ) : (
              <Badge tone="muted" className="gap-1 text-[10px] uppercase tracking-wider">
                {t("Single Model", "Modelo Direto")}
              </Badge>
            )}
          </div>

          <label className="space-y-1 text-xs text-muted-foreground block">
            <span className="text-[11px] font-medium text-foreground/80">
              {t("Active Route / Target", "Rota Ativa / Alvo")}
            </span>
            <Select
              value={val}
              onChange={(e) =>
                set({ [key]: e.target.value }, `Set global ${cap} bridge to ${e.target.value}`)
              }
              className="font-mono text-xs w-full"
            >
              <optgroup
                label={t(
                  "⚡ Resilient Combos (Recommended)",
                  "⚡ Combos Resilientes (Padrão Recomendado)",
                )}
              >
                {matchingCombos.map((c) => (
                  <option key={c.id} value={c.name}>
                    ⚡ {c.name} ({c.models.length} {t("modelos", "modelos")})
                  </option>
                ))}
              </optgroup>
              <optgroup label={t("🤖 Individual Models", "🤖 Modelos Individuais")}>
                {matchingModels.map((m) => (
                  <option key={m.id} value={m.prefixedId}>
                    🤖 {m.prefixedId}
                  </option>
                ))}
              </optgroup>
            </Select>
          </label>
        </div>

        <div className="rounded-lg bg-muted/40 border border-border/40 p-2.5 text-[11px] text-muted-foreground space-y-1">
          {isCombo && selectedCombo ? (
            <>
              <div className="flex items-center justify-between text-foreground font-medium">
                <span className="flex items-center gap-1.5 text-primary">
                  <Zap className="h-3.5 w-3.5" />
                  {t("Smart Failover Bridge", "Ponte Inteligente com Failover")}
                </span>
                <span className="font-mono text-xs bg-primary/10 text-primary px-1.5 py-0.5 rounded">
                  {selectedCombo.models.length} {t("modelos", "modelos")}
                </span>
              </div>
              <div className="truncate text-muted-foreground">
                {t("Interleaved across", "Intercalado entre")}{" "}
                <strong className="text-foreground">
                  {comboProvidersCount} {t("providers", "provedores")}
                </strong>{" "}
                {t("without duplicates.", "sem repetição seguida.")}
              </div>
            </>
          ) : selectedModel ? (
            <>
              <div className="flex items-center justify-between text-foreground font-medium">
                <span>{t("Direct Route", "Roteamento Direto")}</span>
                <span className="font-mono text-xs text-muted-foreground">
                  {selectedModel.providerId}
                </span>
              </div>
              <div className="truncate text-muted-foreground">
                {t("Provider:", "Provedor:")}{" "}
                <strong className="text-foreground">
                  {data.providers.find((p) => p.id === selectedModel.providerId)?.name ??
                    selectedModel.providerId}
                </strong>
              </div>
            </>
          ) : (
            <div className="text-muted-foreground">
              {t("Using automatic bridge routing.", "Utilizando roteamento automático da ponte.")}
            </div>
          )}
        </div>
      </Card>
    );
  };
  return (
    <div>
      <CredentialsPanel />
      <SectionTitle>
        {t("Workspace Memory & VPS Guard", "Memória de Workspace & Proteção VPS")}
      </SectionTitle>
      <div className="mb-4">
        <Card className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-sm">
                {t("Persistent Workspace Memory", "Memória de Workspace & VPS (Anti-Travamento)")}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {s.memory !== false
                  ? t(
                      "Active: saves .omnigetel/ context and guards small models against context overflow.",
                      "Ativo: salva histórico em .omnigetel/ e protege modelos pequenos contra estouro de contexto na VPS.",
                    )
                  : t(
                      "Disabled: stateless requests without local disk persistence.",
                      "Desativado: requisições sem persistência em disco local.",
                    )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => set({ memory: !s.memory })}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                s.memory !== false
                  ? "bg-cyan-500/20 text-cyan-400 border border-cyan-500/30"
                  : "bg-muted/80 text-muted-foreground border border-border"
              }`}
            >
              {s.memory !== false
                ? t("Memory Active", "Memória Ativa")
                : t("Disabled", "Desativado")}
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground leading-snug">
            {t(
              "Guarantees that even 8k models remember tasks from previous weeks without crashing the VPS.",
              "Garante que até modelos de 8k context lembrem do projeto de semanas atrás sem travar a VPS por falta de contexto.",
            )}
          </p>
        </Card>
      </div>
      <SectionTitle>{t("Capability bridges", "Pontes de capacidade")}</SectionTitle>

      {/* Visão Geral de Capacidade & Escala: Provedores Atuais e Futuros, Modelos e Combos */}
      <div className="grid gap-3 sm:grid-cols-3 mb-3">
        <Card className="p-4 space-y-2 border-border/70 bg-card/85 backdrop-blur-md shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-primary" />
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t("Providers Pool", "Pool de Provedores")}
              </span>
            </div>
            <Badge tone="primary" className="text-[10px] font-mono">
              {t("Unlimited", "Ilimitado")}
            </Badge>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono text-foreground">
              {data.providers.length}
            </span>
            <span className="text-xs text-muted-foreground font-medium">
              {t("registered now", "cadastrados agora")}
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground leading-snug">
            {t(
              "Full dynamic support for current and future providers via custom Base URL and multi-keys.",
              "Suporte dinâmico para provedores cadastrados agora e expansão para provedores futuros via Base URL customizada.",
            )}
          </p>
        </Card>

        <Card className="p-4 space-y-2 border-border/70 bg-card/85 backdrop-blur-md shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-primary" />
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t("Catalog Models", "Modelos no Catálogo")}
              </span>
            </div>
            <Badge tone="success" className="text-[10px] font-mono">
              {t("Auto-sync", "Auto-sync")}
            </Badge>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono text-foreground">
              {data.models.length}
            </span>
            <span className="text-xs text-muted-foreground font-medium">
              {t("synchronized models", "modelos sincronizados")}
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground leading-snug">
            {t(
              "Current models pool. Future models from providers are automatically discovered and routed.",
              "Modelos ativos agora. Novos modelos futuros dos provedores são detectados e roteados em tempo real.",
            )}
          </p>
        </Card>

        <Card className="p-4 space-y-2 border-border/70 bg-card/85 backdrop-blur-md shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-amber-500" />
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t("Active Combos", "Combos Ativos (Padrão)")}
              </span>
            </div>
            <Badge tone="success" className="text-[10px] font-mono">
              {t("Bridge Default", "Padrão Pontes")}
            </Badge>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono text-foreground">
              {data.combos.length}
            </span>
            <span className="text-xs text-muted-foreground font-medium">
              {t("resilient clusters", "clusters resilientes")}
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground leading-snug">
            {t(
              "Combos are the primary default for all capability bridges with interleaved zero-downtime routing.",
              "Combos são o padrão de todas as pontes com intercalação inteligente e failover sem downtime.",
            )}
          </p>
        </Card>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 mb-4">
        {pick(
          t("Global vision bridge", "Ponte global de visão"),
          "visionModel",
          "vision",
          <Eye className="h-4 w-4 text-primary" />,
        )}
        {pick(
          t("Global OCR bridge", "Ponte global de OCR"),
          "ocrModel",
          "ocr",
          <FileText className="h-4 w-4 text-primary" />,
        )}
        {pick(
          t("Global search bridge", "Ponte global de busca"),
          "searchModel",
          "search",
          <Search className="h-4 w-4 text-primary" />,
        )}
      </div>
      <RoutingSettings />
      <SectionTitle>{t("Infrastructure", "Infraestrutura")}</SectionTitle>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          {
            key: "database",
            label: "SQLite (WAL)",
            icon: <Database className="h-5 w-5 text-primary" />,
          },
          { key: "api", label: "Router API", icon: <Server className="h-5 w-5 text-primary" /> },
          {
            key: "sessions",
            label: t("Sessions", "Sessões"),
            icon: <ShieldCheck className="h-5 w-5 text-primary" />,
          },
        ].map(({ key, label, icon }) => (
          <Card key={key} className="flex items-center gap-3">
            {icon}
            <span className="flex-1 font-medium">{label}</span>
            {infra[key] && (
              <Badge
                tone={
                  infra[key] === "…" ? "muted" : infra[key].includes("error") ? "danger" : "success"
                }
              >
                {infra[key]}
              </Badge>
            )}
            <Btn size="sm" variant="ghost" onClick={() => void check()}>
              <Plus className="h-3 w-3 rotate-45" />
              {t("Test", "Testar")}
            </Btn>
          </Card>
        ))}
      </div>
    </div>
  );
}
