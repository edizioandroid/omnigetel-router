import { ReactNode } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Btn } from "@/components/metro-ui";
import { useI18n } from "@/lib/i18n";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string | ReactNode;
  itemName?: string | undefined;
  itemSubtext?: string | undefined;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "warning";
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  itemName,
  itemSubtext,
  confirmLabel,
  cancelLabel,
  variant = "danger",
  onConfirm,
}: ConfirmDialogProps) {
  const { t } = useI18n();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-border/70 bg-card/95 backdrop-blur-xl shadow-2xl p-6 sm:rounded-2xl">
        <div className="flex items-start gap-4">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
              variant === "danger"
                ? "border-destructive/30 bg-destructive/15 text-destructive"
                : "border-amber-500/30 bg-amber-500/15 text-amber-500"
            }`}
          >
            {variant === "danger" ? (
              <Trash2 className="h-5 w-5" />
            ) : (
              <AlertTriangle className="h-5 w-5" />
            )}
          </div>
          <div className="flex-1 min-w-0 space-y-1">
            <DialogHeader className="text-left">
              <DialogTitle className="text-base font-semibold leading-snug text-foreground">
                {title}
              </DialogTitle>
              {description && (
                <DialogDescription className="text-xs text-muted-foreground pt-0.5 leading-relaxed">
                  {description}
                </DialogDescription>
              )}
            </DialogHeader>

            {itemName && (
              <div className="mt-3 rounded-lg border border-border/60 bg-muted/40 px-3 py-2 text-xs font-mono text-foreground break-all flex items-center justify-between gap-2">
                <span className="truncate">{itemName}</span>
                {itemSubtext && (
                  <span className="text-[10px] text-muted-foreground shrink-0 uppercase tracking-wider font-sans font-medium">
                    {itemSubtext}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="mt-4 flex flex-row items-center justify-end gap-2 pt-2 border-t border-border/40">
          <Btn
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="px-4"
          >
            {cancelLabel || t("Cancel", "Cancelar")}
          </Btn>
          <Btn
            type="button"
            variant={variant === "danger" ? "danger" : "primary"}
            size="sm"
            onClick={() => {
              onOpenChange(false);
              onConfirm();
            }}
            className="px-4 gap-1.5 shadow-sm"
          >
            {variant === "danger" && <Trash2 className="h-3.5 w-3.5" />}
            {confirmLabel ||
              (variant === "danger" ? t("Delete", "Excluir") : t("Confirm", "Confirmar"))}
          </Btn>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
