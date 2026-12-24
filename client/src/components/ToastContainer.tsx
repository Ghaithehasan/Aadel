import { Check } from "lucide-react";
import { useToast } from "../hooks/useToast";

export function ToastContainer() {
  const { toast, dismissToast } = useToast();
  if (!toast) return null;

  return (
    <div
      data-toast-root
      className="fixed inset-x-4 bottom-6 z-50 flex flex-col items-center gap-2 pointer-events-none"
      role="status"
      aria-live="polite"
    >
      <div className="pointer-events-auto flex items-center gap-3 rounded-field bg-navy px-5 py-3 text-white shadow-lift animate-modal">
        <Check className="h-5 w-5 shrink-0 text-emerald" aria-hidden="true" />
        <span>{toast.message}</span>
        {toast.action && (
          <button
            type="button"
            className="mr-2 min-h-[32px] font-semibold underline underline-offset-4 hover:text-emerald-mist"
            onClick={() => {
              toast.action?.run();
              dismissToast();
            }}
          >
            {toast.action.label}
          </button>
        )}
      </div>
    </div>
  );
}
