import { useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";

export function Sky({ dark }: { dark: boolean }) {
  const stars = useMemo(
    () =>
      Array.from({ length: 90 }, (_, i) => ({
        l: (i * 37.7) % 100,
        t: (i * 53.3) % 100,
        s: 1 + (i % 3),
        d: (i % 7) * 0.5,
      })),
    [],
  );
  return (
    <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden bg-sky">
      <AnimatePresence>
        {dark ? (
          <motion.div
            key="stars"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8 }}
            className="absolute inset-0"
          >
            <div className="absolute -inset-[12%] animate-star-travel">
              {stars.map((s, i) => (
                <span
                  key={i}
                  className="absolute rounded-full bg-on-sky animate-twinkle"
                  style={{
                    left: `${s.l}%`,
                    top: `${s.t}%`,
                    width: s.s,
                    height: s.s,
                    animationDelay: `${s.d}s`,
                  }}
                />
              ))}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="clouds"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8 }}
            className="absolute inset-0"
          >
            {[12, 34, 58, 76, 22, 65].map((top, i) => (
              <div
                key={i}
                className="absolute -left-72 animate-drift"
                style={{
                  top: `${top}%`,
                  animationDelay: `${-i * 8}s`,
                  animationDuration: `${30 + i * 6}s`,
                }}
              >
                <div className="relative h-20 w-72 rounded-full bg-on-sky/25 blur-md">
                  <div className="absolute -top-6 left-10 h-20 w-32 rounded-full bg-on-sky/20" />
                </div>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <motion.div
        key={dark ? "moon" : "sun"}
        initial={{ rotate: -60, x: 120, y: 60, opacity: 0 }}
        animate={{ rotate: 0, x: 0, y: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        style={{ transformOrigin: "-200px 300px" }}
        className="absolute right-10 top-24 sm:right-24"
      >
        <div className="celestial relative h-28 w-28 animate-celestial-float rounded-full sm:h-36 sm:w-36">
          {dark ? (
            <>
              <span className="absolute left-6 top-7 h-6 w-6 rounded-full bg-muted-foreground/15" />
              <span className="absolute bottom-8 right-7 h-9 w-9 rounded-full bg-muted-foreground/10" />
              <span className="absolute bottom-6 left-10 h-4 w-4 rounded-full bg-muted-foreground/15" />
            </>
          ) : (
            <div
              className="absolute -inset-10 animate-spin-slow rounded-full opacity-40"
              style={{
                background:
                  "repeating-conic-gradient(from 0deg, var(--celestial) 0deg 4deg, transparent 4deg 18deg)",
                maskImage: "radial-gradient(circle, transparent 45%, black 50%, transparent 72%)",
              }}
            />
          )}
        </div>
      </motion.div>
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-background/40 to-transparent" />
    </div>
  );
}
