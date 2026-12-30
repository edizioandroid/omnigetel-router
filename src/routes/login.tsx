import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Moon, Sun, Waypoints } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState, type FormEvent } from "react";
import { Sky } from "@/components/Sky";
import { Btn, Input } from "@/components/metro-ui";
import { errorMessage } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useStore } from "@/lib/store";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in — OmniGetel Router" },
      { name: "description", content: "Sign in to the OmniGetel Router administration panel." },
      { property: "og:title", content: "Sign in — OmniGetel Router" },
      { property: "og:description", content: "Administrator sign-in for the OmniGetel Router." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SignIn,
});

function SignIn() {
  const { t, lang, setLang } = useI18n();
  const { session, loading, login } = useStore();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dark, setDark] = useState(true);
  const [themeLoaded, setThemeLoaded] = useState(false);

  useEffect(() => {
    setDark(localStorage.getItem("omnigetel_theme_v2") !== "light");
    setThemeLoaded(true);
  }, []);
  useEffect(() => {
    if (!themeLoaded) return;
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("omnigetel_theme_v2", dark ? "dark" : "light");
  }, [dark, themeLoaded]);
  useEffect(() => {
    if (!loading && session) void navigate({ to: "/" });
  }, [loading, session, navigate]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !username.trim() || !password) return;
    setBusy(true);
    setError(null);
    try {
      await login(username.trim(), password);
      setPassword("");
      await navigate({ to: "/" });
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col text-on-sky">
      <Sky dark={dark} />
      <header className="relative z-10 flex justify-end gap-2 p-6">
        {(["en", "pt"] as const).map((l) => (
          <Btn
            key={l}
            size="sm"
            variant="ghost"
            aria-pressed={lang === l}
            className="bg-on-sky/15 text-on-sky"
            onClick={() => setLang(l)}
          >
            {l.toUpperCase()}
          </Btn>
        ))}
        <Btn
          variant="ghost"
          aria-label={t("Toggle theme", "Alternar tema")}
          title={
            dark
              ? t("Switch to light mode", "Ativar modo claro")
              : t("Switch to dark mode", "Ativar modo escuro")
          }
          aria-pressed={dark}
          onClick={() => setDark((value) => !value)}
          className="h-8 w-8 border-on-sky/20 bg-on-sky/15 p-0 text-on-sky hover:bg-on-sky/25"
        >
          {dark ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
        </Btn>
      </header>
      <motion.main
        initial={{ opacity: 0, rotateY: -16, y: 20 }}
        animate={{ opacity: 1, rotateY: 0, y: 0 }}
        className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-7 pb-24"
      >
        <Waypoints className="mb-6 h-14 w-14" />
        <h1 className="text-3xl font-semibold sm:text-4xl">OmniGetel Router</h1>
        <p className="mt-3 text-lg text-on-sky/75">{t("Welcome back", "Bem-vindo de volta")}</p>
        <h2 className="mb-6 mt-12 text-2xl font-light">{t("Sign in", "Entrar")}</h2>
        <form onSubmit={(event) => void submit(event)} className="flex flex-col">
          <span className="mb-3 text-xs text-on-sky/75">
            {t(
              "Administrator credentials · managed in Settings",
              "Credenciais de administrador · gerenciáveis em Configurações",
            )}
          </span>
          <Input
            className="mb-3"
            aria-label={t("Username", "Usuário")}
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={t("Username", "Usuário")}
          />
          <Input
            className="mb-3"
            type="password"
            aria-label={t("Password", "Senha")}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t("Password", "Senha")}
          />
          {error && (
            <p
              role="alert"
              className="mb-3 rounded-xl bg-destructive/20 px-3 py-2 text-xs text-destructive-foreground"
            >
              {error}
            </p>
          )}
          <Btn
            type="submit"
            disabled={busy || !username.trim() || !password}
            className="w-full justify-between"
          >
            {busy ? t("Signing in…", "Entrando…") : t("Sign in", "Entrar")}
            <ArrowRight className="h-4 w-4" />
          </Btn>
        </form>
      </motion.main>
    </div>
  );
}
