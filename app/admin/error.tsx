"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Admin error boundary:", error);
  }, [error]);

  return (
    <div className="max-w-xl mx-auto py-16 text-center">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-3">
        Admin Page Error
      </h1>
      <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
        Unable to load this admin section. Please verify database connectivity and try again.
      </p>
      <div className="flex justify-center gap-4">
        <button
          type="button"
          onClick={() => reset()}
          className="bg-amber-600 hover:bg-amber-700 text-white px-5 py-2.5 rounded-lg text-sm font-medium"
        >
          Retry
        </button>
        <Link
          href="/admin"
          className="border border-gray-300 dark:border-gray-700 px-5 py-2.5 rounded-lg text-sm font-medium"
        >
          Admin Dashboard
        </Link>
      </div>
    </div>
  );
}
