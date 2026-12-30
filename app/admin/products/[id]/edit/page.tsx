import connectToDatabase from "@/lib/db";
import Product from "@/models/Product";
import { notFound } from "next/navigation";
import EditProductForm from "./EditProductForm";
import mongoose, { Types } from "mongoose";
import { requireAdmin } from "@/lib/admin-auth";
import { AdminDbErrorBanner } from "@/components/AdminDbErrorBanner";
import {
  getProductImageSrc,
  PRODUCT_DATA_IMAGE_MARKER,
} from "@/lib/image-url";
import Link from "next/link";

export const dynamic = "force-dynamic";

type LeanEditProduct = {
  _id: Types.ObjectId | string;
  title: string;
  description: string;
  price: number;
  stock: number;
  fabric: string;
  type: string;
  firstImage?: string | null;
  updatedAt?: Date | string;
};

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    notFound();
  }

  let product: LeanEditProduct | null = null;
  let dbUnavailable = false;

  try {
    await connectToDatabase();
    const [doc] = (await Product.aggregate([
      { $match: { _id: new mongoose.Types.ObjectId(id) } },
      {
        $project: {
          title: 1,
          description: 1,
          price: 1,
          stock: 1,
          fabric: 1,
          type: 1,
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
    ])) as LeanEditProduct[];
    product = doc ?? null;
  } catch (error) {
    console.error("Failed to fetch product for edit:", error);
    dbUnavailable = true;
  }

  if (dbUnavailable) {
    return (
      <div className="max-w-2xl mx-auto">
        <AdminDbErrorBanner />
        <Link href="/admin/products" className="text-amber-600 hover:underline text-sm">
          &larr; Back to Products
        </Link>
      </div>
    );
  }

  if (!product) notFound();

  const hasExistingUpload = product.firstImage === PRODUCT_DATA_IMAGE_MARKER;
  const currentImagePreview = product.firstImage
    ? getProductImageSrc(id, product.firstImage, {
        version: product.updatedAt,
        size: "thumb",
      })
    : "";

  return (
    <EditProductForm
      id={id}
      initialData={{
        title: product.title,
        description: product.description,
        price: product.price,
        stock: product.stock,
        fabric: product.fabric,
        type: product.type,
        imageUrl: hasExistingUpload ? "" : (product.firstImage ?? ""),
        currentImagePreview,
        hasExistingUpload,
      }}
    />
  );
}
