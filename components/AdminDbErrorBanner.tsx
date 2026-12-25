import { AlertTriangle } from "lucide-react";

export function AdminDbErrorBanner({
  title = "Database unavailable",
  message = "Could not connect to MongoDB. Check your MONGODB_URI configuration and network access, then refresh.",
}: {
  title?: string;
  message?: string;
}) {
  return (
    <div className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-4 text-red-800 dark:text-red-300">
      <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" />
      <div className="text-sm">
        <p className="font-semibold">{title}</p>
        <p className="mt-1 opacity-90">{message}</p>
      </div>
    </div>
  );
}
