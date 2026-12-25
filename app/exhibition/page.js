import React from "react";
import Image from "next/image";

export const metadata = {
  title: "Exhibition",
  description:
    "Shop premium ready-to-wear sarees at SareeKraft. Discover designer sarees, cotton sarees, khan sarees, net sarees and more.",
};

const exhibitions = [
  {
    title: "Nashik Exhibition",
    imageUrl: "/shivini naki exhibition.webp",
    description:
      "Star power at our stall! It was a pleasure hosting the lovely Shivani Naik at the Nashik Exhibition. She loved our collection, and her energy was amazing!",
  },
];

export default function ExhibitionPage() {
  return (
    <div className="items-center flex flex-col py-12 px-4">
      <div className="flex items-center justify-center space-x-4 my-6">
        <div className="h-px bg-gray-300 dark:bg-gray-700 w-12"></div>
        <h1 className="text-2xl font-serif font-bold uppercase tracking-widest text-slate-700 dark:text-slate-200">
          Exhibitions
        </h1>
        <div className="h-px bg-gray-300 dark:bg-gray-700 w-12"></div>
      </div>

      <div className="flex flex-wrap justify-center gap-8 mt-6">
        {exhibitions.map((exhibition, index) => (
          <div
            key={index}
            className="items-center bg-amber-50 dark:bg-gray-900 border border-amber-100 dark:border-gray-800 w-full max-w-sm flex flex-col p-8 rounded-2xl shadow-lg"
          >
            <a
              href={exhibition.imageUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Image
                className="rounded-2xl cursor-pointer object-cover"
                width={250}
                height={250}
                src={exhibition.imageUrl}
                alt={exhibition.title}
              />
            </a>

            <div className="items-center text-center">
              <h2 className="font-bold mt-4 text-lg text-gray-900 dark:text-white">
                {exhibition.title}
              </h2>
              <p className="mt-3 text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                {exhibition.description}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
