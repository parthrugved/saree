import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import crypto from "node:crypto";
import connectToDatabase from "@/lib/db";
import Product from "@/models/Product";
import {
  createWebpThumbnail,
  parseImageDataUrl,
} from "@/lib/image-server";

export const runtime = "nodejs";

type ProductImageDoc = {
  _id: mongoose.Types.ObjectId;
  images?: string[];
  updatedAt?: Date;
};

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return new NextResponse("Invalid product ID", { status: 400 });
  }

  const size = request.nextUrl.searchParams.get("size");
  const isThumb = size === "thumb";
  const hasVersion = Boolean(request.nextUrl.searchParams.get("v"));

  try {
    await connectToDatabase();

    const product = await Product.findById(id)
      .select({ images: { $slice: 1 }, updatedAt: 1 })
      .lean<ProductImageDoc>();

    if (!product) {
      return new NextResponse("Product not found", { status: 404 });
    }

    const rawImage = product.images?.[0];
    if (!rawImage || typeof rawImage !== "string") {
      return new NextResponse("Image not found", { status: 404 });
    }

    if (!rawImage.startsWith("data:image/")) {
      if (/^https?:\/\//i.test(rawImage)) {
        return NextResponse.redirect(rawImage, 302);
      }
      const normalized = rawImage.startsWith("/") ? rawImage : `/${rawImage}`;
      return NextResponse.redirect(new URL(normalized, request.url), 302);
    }

    const parsed = parseImageDataUrl(rawImage);
    if (!parsed) {
      return new NextResponse("Invalid stored image", { status: 422 });
    }

    const versionToken = product.updatedAt
      ? String(product.updatedAt.getTime())
      : crypto
          .createHash("sha1")
          .update(parsed.buffer)
          .digest("hex")
          .slice(0, 12);
    const etag = `"${id}-${versionToken}-${isThumb ? "thumb" : "full"}"`;

    if (request.headers.get("if-none-match") === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": hasVersion
            ? "public, max-age=31536000, immutable"
            : "public, max-age=86400, stale-while-revalidate=604800",
        },
      });
    }

    let outputBuffer = parsed.buffer;
    let contentType = parsed.mimeType;

    if (isThumb) {
      outputBuffer = await createWebpThumbnail(parsed.buffer, 560, 75);
      contentType = "image/webp";
    }

    return new NextResponse(new Uint8Array(outputBuffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(outputBuffer.byteLength),
        ETag: etag,
        "Cache-Control": hasVersion
          ? "public, max-age=31536000, immutable"
          : "public, max-age=86400, stale-while-revalidate=604800",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Failed to serve product image:", error);
    return new NextResponse("Failed to load image", { status: 500 });
  }
}
