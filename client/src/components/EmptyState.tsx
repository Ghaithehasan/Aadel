import type { ReactNode } from "react";
import { FileSearch } from "lucide-react";

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-card bg-navy-mist text-navy">
        <FileSearch className="h-7 w-7" aria-hidden="true" />
      </span>
      <h3 className="text-lg font-semibold text-navy">{title}</h3>
      <p className="mb-5 mt-1 max-w-md text-ink-mid">{description}</p>
      {action}
    </div>
  );
}
