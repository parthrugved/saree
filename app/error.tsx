"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Application error boundary:", error);
  }, [error]);

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
      <h1 className="text-3xl font-serif font-bold text-gray-900 dark:text-white mb-3">
        Something went wrong
      </h1>
      <p className="text-gray-600 dark:text-gray-400 max-w-md mb-8">
        We encountered an unexpected error while loading this page. Please try again or return home.
      </p>
      <div className="flex gap-4">
        <button
          type="button"
          onClick={() => reset()}
          className="bg-amber-600 hover:bg-amber-700 text-white px-6 py-3 rounded-full font-medium transition-colors"
        >
          Try Again
        </button>
        <Link
          href="/"
          className="border border-gray-300 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-900 px-6 py-3 rounded-full font-medium transition-colors"
        >
          Go Home
        </Link>
      </div>
    </div>
  );
}
