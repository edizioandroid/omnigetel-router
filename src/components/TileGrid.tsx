import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { useRef, useState, type MouseEvent } from "react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { TILES, type TileDef, type TileId } from "./tiles";

function Tile({
  tile,
  index,
  onOpen,
  badge,
}: {
  tile: TileDef;
  index: number;
  onOpen: (id: TileId) => void;
  badge?: number | undefined;
}) {
  const { lang } = useI18n();
  const [title, sub] = tile[lang];
  const ref = useRef<HTMLButtonElement>(null);
  const mx = useMotionValue(0.5),
    my = useMotionValue(0.5);
  const rx = useSpring(useTransform(my, [0, 1], [10, -10]), { stiffness: 200, damping: 18 });
  const ry = useSpring(useTransform(mx, [0, 1], [-12, 12]), { stiffness: 200, damping: 18 });
  const glare = useTransform(
    [mx, my],
    ([x, y]) =>
      `radial-gradient(circle at ${(x as number) * 100}% ${(y as number) * 100}%, oklch(1 0 0 / 0.28), transparent 55%)`,
  );
  const [shine, setShine] = useState(0);
  const move = (e: MouseEvent) => {
    const r = ref.current!.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width);
    my.set((e.clientY - r.top) / r.height);
  };
  const Icon = tile.icon;
  return (
    <motion.button
      ref={ref}
      onClick={() => onOpen(tile.id)}
      onMouseMove={move}
      onMouseEnter={() => setShine((s) => s + 1)}
      onMouseLeave={() => {
        mx.set(0.5);
        my.set(0.5);
      }}
      initial={{ opacity: 0, rotateX: -70, y: 40 }}
      animate={{ opacity: 1, rotateX: 0, y: 0 }}
      transition={{ delay: 0.05 * index, type: "spring", stiffness: 120, damping: 14 }}
      whileTap={{ scale: 0.94 }}
      style={{ rotateX: rx, rotateY: ry, transformStyle: "preserve-3d" }}
      className={cn(
        "group relative h-36 overflow-hidden rounded-3xl p-5 text-left text-on-sky shadow-tile outline-none focus-visible:ring-4 focus-visible:ring-on-sky/60 sm:h-40",
        tile.color,
        tile.wide ? "col-span-2" : "col-span-1",
      )}
    >
      <motion.div className="pointer-events-none absolute inset-0" style={{ background: glare }} />
      {shine > 0 && (
        <span
          key={shine}
          className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -translate-x-full bg-on-sky/20 animate-shine"
        />
      )}
      <div
        style={{ transform: "translateZ(40px)" }}
        className="relative flex h-full flex-col justify-between"
      >
        <Icon
          className="h-8 w-8 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"
          strokeWidth={1.6}
        />
        <div>
          <div className="text-base font-semibold leading-tight sm:text-lg">{title}</div>
          <div className="mt-0.5 line-clamp-1 text-xs text-on-sky/75">{sub}</div>
        </div>
      </div>
      {!!badge && (
        <span className="absolute right-4 top-4 flex h-6 min-w-6 items-center justify-center rounded-full bg-on-sky px-1.5 text-xs font-bold text-tile-red">
          <span className="absolute inset-0 animate-ping rounded-full bg-on-sky/60" />
          <span className="relative">{badge}</span>
        </span>
      )}
    </motion.button>
  );
}

export function TileGrid({ onOpen }: { onOpen: (id: TileId) => void }) {
  const { data } = useStore();
  const recentFailures = data.logs.filter(
    (l) => l.status === "error" || l.status === "fallback",
  ).length;
  return (
    <div
      style={{ perspective: 1400 }}
      className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6 sm:gap-4"
    >
      {TILES.map((t, i) => (
        <Tile
          key={t.id}
          tile={t}
          index={i}
          onOpen={onOpen}
          badge={t.id === "metrics" ? recentFailures : undefined}
        />
      ))}
    </div>
  );
}
