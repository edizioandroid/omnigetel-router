import {
  forwardRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

type BtnVariant = "primary" | "ghost" | "danger" | "success";
const btnStyles: Record<BtnVariant, string> = {
  primary: "bg-primary text-primary-foreground hover:brightness-110",
  ghost: "glass text-foreground hover:bg-accent",
  danger: "bg-destructive/90 text-destructive-foreground hover:bg-destructive",
  success: "bg-success text-primary-foreground hover:brightness-110",
};
export const Btn = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm" | "md" }
>(({ className, variant = "primary", size = "md", ...p }, ref) => (
  <button
    ref={ref}
    {...p}
    className={cn(
      "inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition-all active:scale-95 disabled:opacity-40 disabled:pointer-events-none",
      size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm",
      btnStyles[variant],
      className,
    )}
  />
));
Btn.displayName = "Btn";

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
  disabled?: boolean | undefined;
}) {
  const { t } = useI18n();
  return (
    <label className="inline-flex cursor-pointer select-none items-center gap-2.5">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-6 w-11 rounded-full transition-colors duration-300",
          checked ? "bg-success" : "bg-muted-foreground/30",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-5 w-5 rounded-full bg-foreground shadow transition-all duration-300",
            checked ? "left-[22px]" : "left-0.5",
          )}
        />
      </button>
      {label && <span className="text-sm">{label}</span>}
      <Badge tone={checked ? "success" : "muted"}>
        {checked ? t("Active", "Ativo") : t("Inactive", "Inativo")}
      </Badge>
    </label>
  );
}

type Tone = "success" | "muted" | "warning" | "danger" | "primary";
const toneStyles: Record<Tone, string> = {
  success: "bg-success/15 text-success",
  muted: "bg-muted text-muted-foreground",
  warning: "bg-warning/15 text-warning",
  danger: "bg-destructive/15 text-destructive",
  primary: "bg-primary/15 text-primary",
};
export function Badge({
  tone = "muted",
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
        toneStyles[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

const field =
  "w-full rounded-xl border border-input bg-muted/60 px-3 text-sm text-foreground placeholder:text-muted-foreground/70 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30";
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...p }, r) => <input ref={r} {...p} className={cn(field, "h-10", className)} />,
);
Input.displayName = "Input";
export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...p }, r) => (
  <textarea ref={r} {...p} className={cn(field, "py-2 font-mono", className)} />
));
Textarea.displayName = "Textarea";
export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...p} className={cn(field, "h-10 [&>option]:bg-popover", className)}>
      {children}
    </select>
  );
}

export function Card({
  className,
  children,
  onClick,
}: {
  className?: string;
  children: ReactNode;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={cn("rounded-2xl border border-border bg-card p-4", className)}
    >
      {children}
    </div>
  );
}
export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 mt-6 flex items-center justify-between gap-2 first:mt-0">
      <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
        {children}
      </h3>
      {right}
    </div>
  );
}
export function Pills<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { v: T; l: string }[];
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          className={cn(
            "rounded-full px-3 py-1 text-xs font-medium transition",
            value === o.v ? "bg-primary text-primary-foreground" : "glass hover:bg-accent",
          )}
        >
          {o.l}
        </button>
      ))}
    </div>
  );
}
export function Th({ children }: { children?: ReactNode }) {
  return (
    <th className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
      {children}
    </th>
  );
}
export function Td({ children, className }: { children?: ReactNode; className?: string }) {
  return <td className={cn("px-3 py-2.5 align-middle", className)}>{children}</td>;
}
export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border">
      <table className="w-full text-sm [&_tbody_tr]:border-t [&_tbody_tr]:border-border [&_tbody_tr:hover]:bg-accent/40">
        {children}
      </table>
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}
