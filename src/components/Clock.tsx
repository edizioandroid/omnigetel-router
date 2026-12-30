import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";

// Time sizes (px) tried from largest to smallest; the first one that clears the
// tiles wins, so the English clock is as big as the screen allows, in place.
const TIME_SIZES = [64, 48, 36, 26, 18, 12];
const dateSize = (time: number) => Math.max(9, Math.round(time * 0.36));
// bottom-8 keeps the clock 32px off the bottom edge; a few px of breathing room.
const BOTTOM_OFFSET = 40;

export function Clock() {
  const { locale, lang } = useI18n();
  const [now, setNow] = useState<Date | null>(null);
  const hasNow = now !== null;
  const ref = useRef<HTMLDivElement>(null);
  const [covered, setCovered] = useState(false);
  useEffect(() => {
    setNow(new Date());
    const i = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(i);
  }, []);

  useEffect(() => {
    if (lang !== "en") return;
    const clock = ref.current;
    if (!clock) return;
    const [time, date] = Array.from(clock.children) as [
      HTMLElement | undefined,
      HTMLElement | undefined,
    ];
    if (!time || !date) return;
    const paint = (size: number, showDate: boolean) => {
      time.style.fontSize = `${size}px`;
      date.style.fontSize = `${dateSize(size)}px`;
      date.style.display = showDate ? "" : "none";
    };
    const check = () => {
      const grid = document.querySelector("main .grid");
      if (!grid) return;
      const box = grid.getBoundingClientRect();
      const doc = document.documentElement;
      // The clock is fixed, the tiles scroll: pick a size that stays clear at the
      // top of the page AND at full scroll, so it never jumps while scrolling.
      const gridBottomDoc = box.bottom + window.scrollY;
      const room =
        Math.min(window.innerHeight - gridBottomDoc, doc.scrollHeight - gridBottomDoc) -
        BOTTOM_OFFSET;
      const gutter = box.left - clock.getBoundingClientRect().left;
      for (const size of TIME_SIZES) {
        paint(size, true);
        const w = clock.offsetWidth;
        const h = clock.offsetHeight;
        // Clear below the tiles, or clear to their left: either one is enough.
        if (h <= room || w <= gutter) return setCovered(false);
        paint(size, false);
        if (clock.offsetHeight <= room || clock.offsetWidth <= gutter) return setCovered(false);
      }
      paint(TIME_SIZES[TIME_SIZES.length - 1] ?? 12, false);
      setCovered(true);
    };
    check();
    const timer = setTimeout(check, 1200);
    window.addEventListener("resize", check);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", check);
    };
  }, [lang, hasNow]);

  if (!now) return null;
  return (
    <div
      ref={ref}
      className={`pointer-events-none fixed bottom-8 left-8 z-10 text-on-sky sm:left-12 ${lang === "en" ? `english-clock ${covered ? "invisible" : ""}` : ""}`}
    >
      <div
        className={
          lang === "en"
            ? "whitespace-nowrap text-4xl font-light tabular-nums drop-shadow-md"
            : "text-6xl font-light tabular-nums drop-shadow-md sm:text-7xl"
        }
      >
        {now.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}
      </div>
      <div
        className={
          lang === "en"
            ? "text-sm capitalize text-on-sky/80 drop-shadow-sm"
            : "text-base capitalize text-on-sky/80 drop-shadow-sm sm:text-lg"
        }
      >
        {now.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}
      </div>
    </div>
  );
}
