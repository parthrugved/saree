"use client";

import { useState, useRef } from "react";
import { updateProduct } from "@/app/actions/product";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Link2, Upload, X, ImageIcon } from "lucide-react";
import { compressImage } from "@/lib/image";
import { FabricCombobox } from "@/components/FabricCombobox";

type ImageMode = "url" | "upload";

interface InitialData {
  title: string;
  description: string;
  price: number;
  stock: number;
  fabric: string;
  type: string;
  imageUrl: string;
  currentImagePreview?: string;
  hasExistingUpload?: boolean;
}

export default function EditProductForm({
  id,
  initialData,
}: {
  id: string;
  initialData: InitialData;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "submitting" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  // Determine starting mode based on whether existing image is an uploaded image or a web URL
  const isInitialUpload =
    Boolean(initialData.hasExistingUpload) ||
    initialData.imageUrl.startsWith("data:");
  const [imageMode, setImageMode] = useState<ImageMode>(isInitialUpload ? "upload" : "url");

  const [imageUrl, setImageUrl] = useState(isInitialUpload ? "" : initialData.imageUrl);
  const [uploadedDataUrl, setUploadedDataUrl] = useState<string | null>(
    initialData.imageUrl.startsWith("data:") ? initialData.imageUrl : null
  );
  const [showExistingPreview, setShowExistingPreview] = useState<boolean>(
    Boolean(initialData.hasExistingUpload && initialData.currentImagePreview)
  );
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(
    isInitialUpload ? "Current image" : null
  );
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErrorMessage("Please select a valid image file.");
      setStatus("error");
      return;
    }
    setStatus("idle");
    setUploadedFileName(file.name);
    try {
      const compressedDataUrl = await compressImage(file);
      setUploadedDataUrl(compressedDataUrl);
      setShowExistingPreview(false);
    } catch {
      setErrorMessage("Failed to process image file.");
      setStatus("error");
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFileChange(e.dataTransfer.files?.[0] ?? null);
  };

  const clearUpload = () => {
    setUploadedDataUrl(null);
    setShowExistingPreview(false);
    setUploadedFileName(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const uploadPreviewSrc =
    uploadedDataUrl ??
    (showExistingPreview ? initialData.currentImagePreview ?? null : null);

  const previewSrc = imageMode === "url" ? imageUrl : (uploadPreviewSrc ?? "");

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setStatus("submitting");

    const formData = new FormData(e.currentTarget);
    const finalImageUrl =
      imageMode === "url" ? imageUrl : (uploadedDataUrl ?? "");
    formData.set("imageUrl", finalImageUrl);

    const result = await updateProduct(id, formData);

    if (result.error) {
      setStatus("error");
      setErrorMessage(result.error);
    } else {
      router.push("/admin/products");
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-6 flex items-center gap-4">
        <Link
          href="/admin/products"
          className="text-gray-500 hover:text-gray-900 dark:hover:text-white"
        >
          <ArrowLeft className="h-6 w-6" />
        </Link>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
          Edit Product
        </h1>
      </div>

      <div className="bg-white dark:bg-gray-900 p-8 rounded-xl shadow-sm border border-gray-100 dark:border-gray-800">
        <form onSubmit={handleSubmit} className="space-y-6">
          {status === "error" && (
            <div className="bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-300 p-4 rounded-lg text-sm">
              {errorMessage}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6">
            {/* Title */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Title
              </label>
              <input
                type="text"
                name="title"
                required
                defaultValue={initialData.title}
                className="w-full px-4 py-2 border rounded-lg bg-transparent dark:border-gray-700 focus:ring-2 focus:ring-amber-500"
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Description
              </label>
              <textarea
                name="description"
                required
                rows={4}
                defaultValue={initialData.description}
                className="w-full px-4 py-2 border rounded-lg bg-transparent dark:border-gray-700 focus:ring-2 focus:ring-amber-500"
              />
            </div>

            {/* Price & Stock */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Price (₹)
                </label>
                <input
                  type="number"
                  name="price"
                  required
                  min="0.01"
                  step="0.01"
                  defaultValue={initialData.price}
                  className="w-full px-4 py-2 border rounded-lg bg-transparent dark:border-gray-700 focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Stock
                </label>
                <input
                  type="number"
                  name="stock"
                  required
                  min="0"
                  defaultValue={initialData.stock}
                  className="w-full px-4 py-2 border rounded-lg bg-transparent dark:border-gray-700 focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            {/* Fabric & Type */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="edit-product-fabric"
                  className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                >
                  Fabric
                </label>
                <FabricCombobox
                  id="edit-product-fabric"
                  defaultValue={initialData.fabric}
                />
              </div>
              <div>
                <label
                  htmlFor="edit-product-type"
                  className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                >
                  Type
                </label>
                <input
                  id="edit-product-type"
                  type="text"
                  name="type"
                  required
                  defaultValue={initialData.type}
                  placeholder="e.g. Ready to wear, One-Minute, Pleated"
                  className="w-full px-4 py-2 border rounded-lg bg-transparent dark:border-gray-700 focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            {/* Image Section */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Product Image
              </label>

              {/* Mode Toggle */}
              <div className="flex rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden mb-4 w-fit">
                <button
                  type="button"
                  onClick={() => setImageMode("url")}
                  className={`flex items-center gap-2 px-4 py-2 text-sm font-medium transition-colors ${
                    imageMode === "url"
                      ? "bg-amber-600 text-white"
                      : "bg-transparent text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800"
                  }`}
                >
                  <Link2 className="h-4 w-4" />
                  Image URL
                </button>
                <button
                  type="button"
                  onClick={() => setImageMode("upload")}
                  className={`flex items-center gap-2 px-4 py-2 text-sm font-medium transition-colors border-l border-gray-200 dark:border-gray-700 ${
                    imageMode === "upload"
                      ? "bg-amber-600 text-white"
                      : "bg-transparent text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800"
                  }`}
                >
                  <Upload className="h-4 w-4" />
                  Upload from Device
                </button>
              </div>

              {/* URL Input */}
              {imageMode === "url" && (
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://images.unsplash.com/..."
                  className="w-full px-4 py-2 border rounded-lg bg-transparent dark:border-gray-700 focus:ring-2 focus:ring-amber-500"
                />
              )}

              {/* File Upload */}
              {imageMode === "upload" && (
                <div>
                  {!uploadPreviewSrc ? (
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={handleDrop}
                      className={`relative flex flex-col items-center justify-center gap-3 w-full rounded-lg border-2 border-dashed cursor-pointer transition-colors py-10 ${
                        isDragging
                          ? "border-amber-500 bg-amber-50 dark:bg-amber-950/20"
                          : "border-gray-300 dark:border-gray-700 hover:border-amber-400 dark:hover:border-amber-500 hover:bg-gray-50 dark:hover:bg-gray-800/50"
                      }`}
                    >
                      <div className="flex items-center justify-center w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-900/40">
                        <ImageIcon className="h-6 w-6 text-amber-600" />
                      </div>
                      <div className="text-center">
                        <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                          Click to browse or drag &amp; drop
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-500 mt-1">
                          Supports JPG, PNG, WEBP, GIF — automatically converted to WebP
                        </p>
                      </div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                      />
                    </div>
                  ) : (
                    <div className="relative rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={uploadPreviewSrc}
                        alt="Uploaded preview"
                        className="w-full h-48 object-cover"
                      />
                      <div className="flex items-center justify-between px-3 py-2 bg-gray-50 dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700">
                        <span className="text-xs text-gray-600 dark:text-gray-400 truncate max-w-[80%]">
                          {uploadedFileName}
                        </span>
                        <button
                          type="button"
                          onClick={clearUpload}
                          className="flex items-center gap-1 text-xs text-red-500 hover:text-red-700 font-medium"
                        >
                          <X className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Live preview for URL mode */}
              {imageMode === "url" && previewSrc && (
                <div className="mt-3 rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewSrc}
                    alt="Preview"
                    className="w-full h-48 object-cover"
                    onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                    onLoad={(e) => { (e.target as HTMLImageElement).style.display = ""; }}
                  />
                </div>
              )}

              {/* Keep-existing note when no new image is set */}
              {imageMode === "url" && !imageUrl && initialData.imageUrl && (
                <p className="mt-2 text-xs text-gray-500 dark:text-gray-500">
                  Leave empty to keep the existing image.
                </p>
              )}
              {imageMode === "upload" && !uploadedDataUrl && (initialData.imageUrl || initialData.hasExistingUpload) && (
                <p className="mt-2 text-xs text-gray-500 dark:text-gray-500">
                  No new image selected — existing image will be kept.
                </p>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t dark:border-gray-800">
            <Link
              href="/admin/products"
              className="px-6 py-2 rounded-lg border border-gray-300 dark:border-gray-700 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={status === "submitting"}
              className="bg-amber-600 hover:bg-amber-700 text-white font-medium py-2 px-6 rounded-lg transition-colors disabled:opacity-70"
            >
              {status === "submitting" ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
