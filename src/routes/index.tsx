import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { LogOut, Moon, Sun, Waypoints } from "lucide-react";
import { useEffect, useState } from "react";
import { BookBoxer } from "@/components/BookBoxer";
import { Clock } from "@/components/Clock";
import { Sky } from "@/components/Sky";
import { TileGrid } from "@/components/TileGrid";
import type { TileId } from "@/components/tiles";
import { useI18n } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { Btn } from "@/components/metro-ui";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "OmniGetel Router" },
      {
        name: "description",
        content:
          "Metro-style LLM gateway: providers, prefixed models, combos, memory and routing in one immersive panel.",
      },
      { property: "og:title", content: "OmniGetel Router" },
      {
        property: "og:description",
        content: "Route, combine and orchestrate AI models from a 3D Metro dashboard.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Desktop,
});

function Desktop() {
  const { t, lang, setLang } = useI18n();
  const { session, loading, logout } = useStore();
  const navigate = useNavigate();
  const [dark, setDark] = useState(true);
  const [themeLoaded, setThemeLoaded] = useState(false);
  const [open, setOpen] = useState<TileId | null>(null);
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
    if (!loading && !session) void navigate({ to: "/login" });
  }, [loading, session, navigate]);

  return (
    <div className="relative min-h-screen overflow-hidden">
      <Sky dark={dark} />
      <motion.main
        animate={{
          scale: open ? 0.94 : 1,
          rotateX: open ? 8 : 0,
          filter: open ? "blur(3px)" : "blur(0px)",
        }}
        transition={{ duration: 0.5 }}
        style={{ transformPerspective: 1600 }}
        className="relative z-10 mx-auto max-w-6xl px-5 pb-48 pt-8 sm:px-10"
      >
        <header className="mb-10 flex flex-wrap items-center gap-3 text-on-sky">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-on-sky/15 backdrop-blur">
            <Waypoints className="h-6 w-6" />
          </div>
          <div className="mr-auto min-w-0">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">OmniGetel Router</h1>
            <p className="text-xs text-on-sky/75">
              {t("Intelligent LLM gateway", "Gateway inteligente de LLM")}
              {session ? ` · ${session.username}` : ""}
            </p>
          </div>
          <div
            className="flex rounded-full bg-on-sky/15 p-1 text-xs font-semibold backdrop-blur"
            role="group"
            aria-label="Language"
          >
            {(["en", "pt"] as const).map((l) => (
              <button
                key={l}
                onClick={() => setLang(l)}
                className={`rounded-full px-3 py-1.5 uppercase transition ${lang === l ? "bg-on-sky text-tile-slate" : "text-on-sky"}`}
              >
                {l}
              </button>
            ))}
          </div>
          <button
            onClick={() => setDark((d) => !d)}
            aria-label={t("Toggle theme", "Alternar tema")}
            className="relative h-10 w-10 overflow-hidden rounded-full bg-on-sky/15 backdrop-blur transition hover:bg-on-sky/25"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={dark ? "m" : "s"}
                initial={{ rotate: -180, y: 20, opacity: 0 }}
                animate={{ rotate: 0, y: 0, opacity: 1 }}
                exit={{ rotate: 180, y: -20, opacity: 0 }}
                transition={{ duration: 0.6 }}
                className="absolute inset-0 flex items-center justify-center"
              >
                {dark ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
              </motion.span>
            </AnimatePresence>
          </button>
          <Btn
            variant="ghost"
            className="border-on-sky/20 bg-on-sky/15 text-on-sky hover:bg-on-sky/25"
            onClick={() => {
              void logout().then(() => navigate({ to: "/login" }));
            }}
          >
            <LogOut className="h-4 w-4" />
            {t("Sign out", "Sair")}
          </Btn>
        </header>
        <motion.h2
          initial={{ opacity: 0, x: -30 }}
          animate={{ opacity: 1, x: 0 }}
          className="mb-5 text-4xl font-light text-on-sky drop-shadow sm:text-5xl"
        >
          {t("Start", "Iniciar")}
        </motion.h2>
        <TileGrid onOpen={setOpen} />
      </motion.main>
      <Clock />
      <BookBoxer open={open} onClose={() => setOpen(null)} onNavigate={setOpen} />
    </div>
  );
}
