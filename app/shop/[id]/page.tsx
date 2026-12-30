import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/db";
import Product from "@/models/Product";
import { cleanupExpiredReservations } from "@/lib/inventory";
import { AddToCartButton } from "@/components/AddToCartButton";
import { ShieldCheck, Truck, RefreshCw, AlertTriangle } from "lucide-react";
import {
  getProductImageSrc,
  PRODUCT_DATA_IMAGE_MARKER,
} from "@/lib/image-url";

export const dynamic = "force-dynamic";

interface ProductDetail {
  _id: string;
  id?: string;
  title: string;
  description: string;
  price: number;
  images: string[];
  fabric: string;
  type: string;
  stock?: number;
  updatedAt?: string;
}

async function getProduct(id: string): Promise<{
  product: ProductDetail | null;
  dbUnavailable: boolean;
}> {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return { product: null, dbUnavailable: false };
  }

  try {
    await connectToDatabase();
    await cleanupExpiredReservations(5);
    const [product] = await Product.aggregate([
      { $match: { _id: new mongoose.Types.ObjectId(id) } },
      {
        $project: {
          title: 1,
          description: 1,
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
    ]);
    if (!product) {
      return { product: null, dbUnavailable: false };
    }
    const imageSrc = getProductImageSrc(id, product.firstImage, {
      version: product.updatedAt,
      size: "full",
    });
    const cartImageSrc = getProductImageSrc(id, product.firstImage, {
      version: product.updatedAt,
      size: "thumb",
    });
    return {
      product: {
        _id: String(product._id),
        title: product.title,
        description: product.description,
        price: product.price,
        images: [cartImageSrc, imageSrc],
        fabric: product.fabric,
        type: product.type,
        stock: typeof product.stock === "number" ? product.stock : undefined,
        updatedAt: product.updatedAt
          ? new Date(product.updatedAt).toISOString()
          : undefined,
      },
      dbUnavailable: false,
    };
  } catch (error) {
    console.error("Failed to fetch product detail:", error);
    return { product: null, dbUnavailable: true };
  }
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { product, dbUnavailable } = await getProduct(id);

  if (dbUnavailable) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center">
        <div className="flex flex-col items-center rounded-2xl border border-amber-200 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-950/20 p-10">
          <AlertTriangle className="h-10 w-10 text-amber-600 mb-4" />
          <h1 className="text-2xl font-serif font-bold text-gray-900 dark:text-white mb-2">
            Product details temporarily unavailable
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
            We could not connect to our product catalog right now. Please try again shortly.
          </p>
          <Link
            href="/shop"
            className="bg-amber-600 hover:bg-amber-700 text-white px-6 py-2.5 rounded-full text-sm font-medium transition-colors"
          >
            Back to Shop
          </Link>
        </div>
      </div>
    );
  }

  if (!product) {
    notFound();
  }

  const isOutOfStock = typeof product.stock === "number" && product.stock <= 0;
  const heroImageSrc = product.images[1] || product.images[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
        {/* Images */}
        <div className="relative h-[600px] w-full rounded-2xl overflow-hidden bg-gray-100 dark:bg-gray-900">
          <Image
            src={heroImageSrc}
            alt={product.title}
            fill
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover"
            unoptimized={heroImageSrc.startsWith("/api/products/")}
            preload
          />
        </div>

        {/* Details */}
        <div className="flex flex-col">
          <div className="mb-2 flex items-center gap-2">
            <span className="text-sm font-medium text-amber-600 bg-amber-50 dark:bg-amber-900/20 px-3 py-1 rounded-full">
              {product.type} Saree
            </span>
            {isOutOfStock ? (
              <span className="text-sm font-medium text-red-600 bg-red-50 dark:bg-red-900/20 px-3 py-1 rounded-full">
                Out of Stock
              </span>
            ) : typeof product.stock === "number" && product.stock <= 5 ? (
              <span className="text-sm font-medium text-amber-700 bg-amber-100 dark:bg-amber-900/30 dark:text-amber-300 px-3 py-1 rounded-full">
                Only {product.stock} left
              </span>
            ) : null}
          </div>
          <h1 className="text-3xl md:text-4xl font-serif font-bold text-gray-900 dark:text-white mt-4 mb-2">
            {product.title}
          </h1>
          <p className="text-2xl font-semibold text-gray-900 dark:text-white mb-6">
            ₹{product.price.toLocaleString()}
          </p>

          <div className="prose prose-sm dark:prose-invert mb-8 text-gray-600 dark:text-gray-400">
            <p>{product.description}</p>
          </div>

          <div className="mb-8">
            <h3 className="font-medium text-gray-900 dark:text-white mb-2">Fabric Details</h3>
            <p className="text-gray-600 dark:text-gray-400">{product.fabric}</p>
          </div>

          <div className="mt-auto pt-8 border-t border-gray-200 dark:border-gray-800">
            <AddToCartButton product={product} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-8 pt-8 border-t border-gray-200 dark:border-gray-800">
            <div className="flex flex-col items-center text-center gap-2">
              <ShieldCheck className="h-6 w-6 text-amber-600" />
              <span className="text-sm font-medium">Premium Quality</span>
            </div>
            <div className="flex flex-col items-center text-center gap-2">
              <Truck className="h-6 w-6 text-amber-600" />
              <span className="text-sm font-medium">Free Shipping</span>
            </div>
            {/* <div className="flex flex-col items-center text-center gap-2">
              <RefreshCw className="h-6 w-6 text-amber-600" />
              <span className="text-sm font-medium">Easy Returns</span>
            </div> */}
          </div>
        </div>
      </div>
    </div>
  );
}
