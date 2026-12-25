"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Global error boundary:", error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col items-center justify-center bg-white text-gray-900 px-4 text-center font-sans">
        <h1 className="text-3xl font-bold mb-3">Something went wrong</h1>
        <p className="text-gray-600 max-w-md mb-6">
          An unexpected application error occurred. Please reload and try again.
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="bg-amber-600 hover:bg-amber-700 text-white px-6 py-3 rounded-full font-medium"
        >
          Try Again
        </button>
      </body>
    </html>
  );
}
