import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { TILES, type TileId } from "./tiles";
import { BOXERS } from "./boxers";

const pageVariants = {
  enter: (dir: number) => ({ rotateY: dir >= 0 ? 105 : -105, opacity: 0, scale: 0.96 }),
  center: { rotateY: 0, opacity: 1, scale: 1 },
  exit: (dir: number) => ({ rotateY: dir >= 0 ? -105 : 105, opacity: 0, scale: 0.96 }),
};

export function BookBoxer({
  open,
  onClose,
  onNavigate,
}: {
  open: TileId | null;
  onClose: () => void;
  onNavigate: (id: TileId) => void;
}) {
  const { lang, t } = useI18n();
  const [dir, setDir] = useState(1);
  const idx = open ? TILES.findIndex((x) => x.id === open) : -1;
  const go = (d: number) => {
    const n = TILES[(idx + d + TILES.length) % TILES.length];
    setDir(d);
    if (n) onNavigate(n.id);
  };

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => {
      if (document.querySelector("[role=dialog][data-state=open]")) return;
      if (e.key === "Escape") onClose();
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });
  useEffect(() => {
    if (open === null) setDir(1);
  }, [open]);

  const tile = idx >= 0 ? TILES[idx] : null;
  const Body = open ? BOXERS[open] : null;

  return (
    <AnimatePresence>
      {open && tile && Body && (
        <motion.div
          key="backdrop"
          className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { delay: 0.25 } }}
        >
          <div className="absolute inset-0 bg-background/50 backdrop-blur-sm" onClick={onClose} />
          <div className="relative w-full max-w-5xl" style={{ perspective: 2600 }}>
            {/* page stack under the current page: book thickness */}
            <div className="absolute inset-0 translate-x-2 translate-y-2 rounded-3xl bg-page opacity-60" />
            <div className="absolute inset-0 translate-x-1 translate-y-1 rounded-3xl bg-page opacity-80" />
            <AnimatePresence mode="wait" custom={dir} initial>
              <motion.section
                key={open}
                custom={dir}
                variants={pageVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.55, ease: [0.645, 0.045, 0.355, 1] }}
                style={{
                  transformOrigin: dir >= 0 ? "left center" : "right center",
                  transformStyle: "preserve-3d",
                }}
                role="dialog"
                aria-modal="true"
                aria-label={tile[lang][0]}
                className="relative flex max-h-[88vh] flex-col overflow-hidden rounded-3xl border border-border bg-page shadow-page backdrop-blur-2xl"
              >
                <div className="pointer-events-none absolute inset-0 page-edge" />
                <motion.div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-on-sky/0 via-on-sky/15 to-on-sky/0"
                  initial={{ x: dir >= 0 ? "100%" : "-100%" }}
                  animate={{ x: dir >= 0 ? "-100%" : "100%" }}
                  transition={{ duration: 0.8 }}
                />
                <header className="relative flex items-center gap-4 border-b border-border p-5 sm:px-8">
                  <div
                    className={cn(
                      "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-on-sky shadow-tile",
                      tile.color,
                    )}
                  >
                    <tile.icon className="h-6 w-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-xl font-semibold sm:text-2xl">{tile[lang][0]}</h2>
                    <p className="truncate text-sm text-muted-foreground">{tile[lang][1]}</p>
                  </div>
                  <span className="hidden font-mono text-xs text-muted-foreground sm:block">
                    {String(idx + 1).padStart(2, "0")} / {TILES.length}
                  </span>
                  <button
                    onClick={() => go(-1)}
                    aria-label={t("Previous page", "Página anterior")}
                    className="glass hidden h-9 w-9 items-center justify-center rounded-full hover:bg-accent sm:flex"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => go(1)}
                    aria-label={t("Next page", "Próxima página")}
                    className="glass hidden h-9 w-9 items-center justify-center rounded-full hover:bg-accent sm:flex"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    onClick={onClose}
                    aria-label={t("Close", "Fechar")}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-muted transition hover:rotate-90 hover:bg-destructive"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </header>
                <div className="relative flex-1 overflow-y-auto p-5 sm:p-8">
                  <Body />
                </div>
              </motion.section>
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
