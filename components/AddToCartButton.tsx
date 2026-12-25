"use client";

import { useCart, CartItem } from "@/context/CartContext";
import { ShoppingBag } from "lucide-react";
import { getSafeImageSrc } from "@/lib/image-url";

export interface AddToCartProduct {
  _id?: string | { toString(): string };
  id?: string;
  title: string;
  price: number;
  images?: string[];
  stock?: number;
}

export function AddToCartButton({ product }: { product: AddToCartProduct }) {
  const { addToCart } = useCart();

  const productId = (product._id ? product._id.toString() : product.id) || "";
  const isOutOfStock = typeof product.stock === "number" && product.stock <= 0;

  const item: CartItem = {
    id: productId,
    title: product.title,
    price: product.price,
    image: getSafeImageSrc(product.images?.[0], productId),
    quantity: 1,
  };

  return (
    <button
      type="button"
      disabled={isOutOfStock}
      onClick={() => addToCart(item)}
      className="w-full bg-amber-600 hover:bg-amber-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white px-8 py-4 rounded-full text-lg font-medium transition-all shadow-lg hover:shadow-amber-600/50 disabled:shadow-none flex items-center justify-center gap-2"
    >
      <ShoppingBag className="h-5 w-5" />
      {isOutOfStock ? "Out of Stock" : "Add to Cart"}
    </button>
  );
}
