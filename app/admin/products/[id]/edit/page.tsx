import connectToDatabase from "@/lib/db";
import Product from "@/models/Product";
import { notFound } from "next/navigation";
import EditProductForm from "./EditProductForm";
import mongoose, { Types } from "mongoose";
import { requireAdmin } from "@/lib/admin-auth";
import { AdminDbErrorBanner } from "@/components/AdminDbErrorBanner";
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
  images: string[];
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
    product = await Product.findById(id).lean<LeanEditProduct>();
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
        imageUrl: product.images?.[0] ?? "",
      }}
    />
  );
}
