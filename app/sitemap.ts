import type { MetadataRoute } from "next";
import connectToDatabase from "@/lib/db";
import Product from "@/models/Product";

export const dynamic = "force-dynamic";

function getSiteUrl(): string {
  const raw = process.env.NEXTAUTH_URL;
  if (raw) {
    try {
      return new URL(raw).origin;
    } catch {
      // Fallback below
    }
  }
  return "https://sareekraft.in";
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: siteUrl, changeFrequency: "weekly", priority: 1 },
    { url: `${siteUrl}/shop`, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/about`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${siteUrl}/contact`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${siteUrl}/exhibition`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${siteUrl}/feedback`, changeFrequency: "monthly", priority: 0.6 },
  ];

  try {
    await connectToDatabase();
    const products = await Product.find({}, { _id: 1, updatedAt: 1 }).lean();
    const productRoutes: MetadataRoute.Sitemap = products.map((product) => ({
      url: `${siteUrl}/shop/${product._id.toString()}`,
      lastModified: product.updatedAt ? new Date(product.updatedAt) : new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    }));
    return [...staticRoutes, ...productRoutes];
  } catch {
    return staticRoutes;
  }
}
