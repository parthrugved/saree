"use server";

import connectToDatabase from "@/lib/db";
import Product from "@/models/Product";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import mongoose from "mongoose";
import { convertDataUrlToWebp } from "@/lib/image-server";
import { isSelfImageApiUrl } from "@/lib/image-url";

async function isAdmin() {
  const session = await getServerSession(authOptions);
  return session?.user?.role === "admin";
}

type ProductUpdateData = {
  title: string;
  description: string;
  price: number;
  stock: number;
  fabric: string;
  type: string;
  images?: string[];
};

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Something went wrong";
}

function isValidPrice(price: number): boolean {
  return (
    Number.isFinite(price) &&
    price > 0 &&
    Math.abs(price * 100 - Math.round(price * 100)) <= 1e-6
  );
}

/**
 * Normalizes and validates product image URLs (HTTPS/HTTP, data URIs, or local /public paths).
 */
function normalizeProductImageUrl(raw: string): { valid: boolean; value: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, value: "" };
  }

  if (/^data:image\/(png|jpeg|jpg|webp|gif|bmp|avif);base64,/i.test(trimmed)) {
    return { valid: true, value: trimmed };
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return { valid: true, value: trimmed };
      }
    } catch {
      return { valid: false, value: "" };
    }
  }

  // Reject other explicit schemes such as javascript:, file:, etc.
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)) {
    return { valid: false, value: "" };
  }

  if (isSelfImageApiUrl(trimmed)) {
    return { valid: true, value: "" };
  }

  let localPath = trimmed.replace(/^\/public/, "");
  if (!localPath.startsWith("/")) {
    localPath = `/${localPath}`;
  }
  localPath = localPath.replace(/ /g, "%20");
  return { valid: true, value: localPath };
}

async function resolveStoredImageUrl(raw: string): Promise<{ valid: boolean; value: string; error?: string }> {
  const normalized = normalizeProductImageUrl(raw);
  if (!normalized.valid) {
    return { valid: false, value: "", error: "Invalid product image URL" };
  }

  if (normalized.value.startsWith("data:image/")) {
    try {
      const webpDataUrl = await convertDataUrlToWebp(normalized.value);
      return { valid: true, value: webpDataUrl };
    } catch (error) {
      return {
        valid: false,
        value: "",
        error: error instanceof Error ? error.message : "Failed to convert image to WebP",
      };
    }
  }

  return { valid: true, value: normalized.value };
}

export async function createProduct(formData: FormData) {
  try {
    if (!(await isAdmin())) {
      return { error: "Unauthorized" };
    }

    const title = formData.get("title");
    const description = formData.get("description");
    const priceValue = formData.get("price");
    const stockValue = formData.get("stock");
    const fabric = formData.get("fabric");
    const type = formData.get("type");
    const imageUrl = formData.get("imageUrl");

    if (
      typeof title !== "string" ||
      !title.trim() ||
      typeof description !== "string" ||
      !description.trim() ||
      typeof fabric !== "string" ||
      !fabric.trim() ||
      typeof type !== "string" ||
      !type.trim()
    ) {
      return { error: "Please provide all required product details" };
    }

    const price = Number(priceValue);
    const stock = Number(stockValue);

    if (!isValidPrice(price)) {
      return { error: "Invalid product price" };
    }

    if (!Number.isInteger(stock) || stock < 0) {
      return { error: "Invalid stock quantity" };
    }

    const normalizedImg = await resolveStoredImageUrl(
      typeof imageUrl === "string" ? imageUrl : ""
    );
    if (!normalizedImg.valid) {
      return { error: normalizedImg.error || "Invalid product image URL" };
    }

    await connectToDatabase();

    const randomSeed = Date.now().toString();
    const finalImages = normalizedImg.value
      ? [normalizedImg.value]
      : [`https://picsum.photos/seed/${randomSeed}/600/800`];

    const newProduct = new Product({
      title: title.trim(),
      description: description.trim(),
      price,
      stock,
      fabric: fabric.trim(),
      type: type.trim(),
      images: finalImages,
    });

    await newProduct.save();

    revalidatePath("/");
    revalidatePath("/admin/products");
    revalidatePath("/shop");

    return { success: true };
  } catch (error: unknown) {
    return { error: getErrorMessage(error) };
  }
}

export async function updateProduct(
  id: string,
  formData: FormData
) {
  try {
    if (!(await isAdmin())) {
      return { error: "Unauthorized" };
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return { error: "Invalid product ID" };
    }

    const title = formData.get("title");
    const description = formData.get("description");
    const priceValue = formData.get("price");
    const stockValue = formData.get("stock");
    const fabric = formData.get("fabric");
    const type = formData.get("type");
    const imageUrl = formData.get("imageUrl");

    if (
      typeof title !== "string" ||
      !title.trim() ||
      typeof description !== "string" ||
      !description.trim() ||
      typeof fabric !== "string" ||
      !fabric.trim() ||
      typeof type !== "string" ||
      !type.trim()
    ) {
      return { error: "Please provide all required product details" };
    }

    const price = Number(priceValue);
    const stock = Number(stockValue);

    if (!isValidPrice(price)) {
      return { error: "Invalid product price" };
    }

    if (!Number.isInteger(stock) || stock < 0) {
      return { error: "Invalid stock quantity" };
    }

    const normalizedImg = await resolveStoredImageUrl(
      typeof imageUrl === "string" ? imageUrl : ""
    );
    if (!normalizedImg.valid) {
      return { error: normalizedImg.error || "Invalid product image URL" };
    }

    await connectToDatabase();

    const updateData: ProductUpdateData = {
      title: title.trim(),
      description: description.trim(),
      price,
      stock,
      fabric: fabric.trim(),
      type: type.trim(),
    };

    if (normalizedImg.value) {
      updateData.images = [normalizedImg.value];
    }

    const updatedProduct = await Product.findByIdAndUpdate(
      id,
      updateData,
      { returnDocument: "after", runValidators: true }
    );

    if (!updatedProduct) {
      return { error: "Product not found" };
    }

    revalidatePath("/");
    revalidatePath("/admin/products");
    revalidatePath(`/admin/products/${id}/edit`);
    revalidatePath("/shop");
    revalidatePath(`/shop/${id}`);

    return { success: true };
  } catch (error: unknown) {
    return { error: getErrorMessage(error) };
  }
}

export async function deleteProduct(id: string) {
  try {
    if (!(await isAdmin())) {
      return { error: "Unauthorized" };
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return { error: "Invalid product ID" };
    }

    await connectToDatabase();

    const deletedProduct = await Product.findByIdAndDelete(id);

    if (!deletedProduct) {
      return { error: "Product not found" };
    }

    revalidatePath("/");
    revalidatePath("/admin/products");
    revalidatePath("/shop");
    revalidatePath(`/shop/${id}`);

    return { success: true };
  } catch (error: unknown) {
    return { error: getErrorMessage(error) };
  }
}
