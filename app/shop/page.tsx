import connectToDatabase from "@/lib/db";
import Product from "@/models/Product";
import { cleanupExpiredReservations } from "@/lib/inventory";
import { ShopProductGrid } from "@/components/ShopProductGrid";
import {
  getProductImageSrc,
  PRODUCT_DATA_IMAGE_MARKER,
} from "@/lib/image-url";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shop Collection",
  description:
    "Browse Sareekraft's curated collection of ready-to-wear silk, cotton, and georgette sarees.",
};

interface RawProductItem {
  _id: unknown;
  title: string;
  price: number;
  firstImage?: string | null;
  fabric: string;
  type: string;
  stock?: number;
  updatedAt?: Date | string;
}

async function getProducts(): Promise<{
  products: RawProductItem[];
  dbUnavailable: boolean;
}> {
  try {
    await connectToDatabase();
    await cleanupExpiredReservations(5);
    const products = (await Product.aggregate([
      {
        $project: {
          title: 1,
          price: 1,
          fabric: 1,
          type: 1,
          stock: 1,
          updatedAt: 1,
          firstImage: {
            $let: {
              vars: { img: { $arrayElemAt: ["$images", 0] } },
              in: {
                $cond: [
                  {
                    $eq: [
                      { $substrCP: [{ $ifNull: ["$$img", ""] }, 0, 11] },
                      "data:image/",
                    ],
                  },
                  PRODUCT_DATA_IMAGE_MARKER,
                  "$$img",
                ],
              },
            },
          },
        },
      },
    ])) as RawProductItem[];
    return { products, dbUnavailable: false };
  } catch (error) {
    console.error("Failed to fetch shop products:", error);
    return { products: [], dbUnavailable: true };
  }
}

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; fabric?: string }>;
}) {
  const { type, fabric } = await searchParams;
  const { products, dbUnavailable } = await getProducts();

  const serialized = products.map((p: RawProductItem) => {
    const id = String(p._id);
    return {
      _id: id,
      title: p.title,
      price: p.price,
      imageSrc: getProductImageSrc(id, p.firstImage, {
        version: p.updatedAt,
        size: "thumb",
      }),
      fabric: p.fabric,
      type: p.type,
      stock: typeof p.stock === "number" ? p.stock : undefined,
    };
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <ShopProductGrid
        products={serialized}
        initialFabric={fabric}
        initialType={type}
        dbUnavailable={dbUnavailable}
      />
    </div>
  );
}
