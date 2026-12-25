import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
      <p className="text-sm font-semibold uppercase tracking-widest text-amber-600 mb-2">
        404
      </p>
      <h1 className="text-4xl font-serif font-bold text-gray-900 dark:text-white mb-4">
        Page Not Found
      </h1>
      <p className="text-gray-600 dark:text-gray-400 max-w-md mb-8">
        The saree or page you are looking for could not be found.
      </p>
      <div className="flex gap-4">
        <Link
          href="/shop"
          className="bg-amber-600 hover:bg-amber-700 text-white px-6 py-3 rounded-full font-medium transition-colors"
        >
          Browse Shop
        </Link>
        <Link
          href="/"
          className="border border-gray-300 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-900 px-6 py-3 rounded-full font-medium transition-colors"
        >
          Return Home
        </Link>
      </div>
    </div>
  );
}
