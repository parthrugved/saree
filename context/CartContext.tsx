"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  startTransition,
} from "react";
import { getCouponByCode, type CouponCode } from "@/lib/coupons";

export type CartItem = {
  id: string;
  title: string;
  price: number;
  image: string;
  quantity: number;
};

type CartContextType = {
  cart: CartItem[];
  addToCart: (item: CartItem) => void;
  removeFromCart: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  isCartOpen: boolean;
  setIsCartOpen: (isOpen: boolean) => void;
  cartTotal: number;
  couponCode: CouponCode | null;
  applyCoupon: (code: string) => boolean;
  removeCoupon: () => void;
};

const CartContext = createContext<CartContextType | undefined>(undefined);

function isValidCartItem(value: unknown): value is CartItem {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    item.id.length > 0 &&
    typeof item.title === "string" &&
    typeof item.price === "number" &&
    Number.isFinite(item.price) &&
    item.price > 0 &&
    typeof item.quantity === "number" &&
    Number.isInteger(item.quantity) &&
    item.quantity >= 1 &&
    item.quantity <= 99 &&
    typeof item.image === "string"
  );
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [couponCode, setCouponCode] = useState<CouponCode | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);

  // Restore the saved cart after the component mounts.
  useEffect(() => {
    try {
      const savedCart = localStorage.getItem("sareekraft_cart");
      const savedCoupon = localStorage.getItem("sareekraft_coupon");
      const validCoupon = getCouponByCode(savedCoupon);

      if (savedCart) {
        const parsed: unknown = JSON.parse(savedCart);

        if (Array.isArray(parsed)) {
          const validItems = parsed.filter(isValidCartItem);
          startTransition(() => {
            setCart(validItems);
            if (validCoupon) {
              setCouponCode(validCoupon.code);
            }
          });
        }
      } else if (validCoupon) {
        startTransition(() => {
          setCouponCode(validCoupon.code);
        });
      }
    } catch (error) {
      console.error("Failed to restore cart:", error);
    } finally {
      startTransition(() => {
        setIsHydrated(true);
      });
    }
  }, []);

  // Never overwrite saved data before restoration finishes.
  useEffect(() => {
    if (!isHydrated) return;

    try {
      localStorage.setItem("sareekraft_cart", JSON.stringify(cart));
      if (couponCode) {
        localStorage.setItem("sareekraft_coupon", couponCode);
      } else {
        localStorage.removeItem("sareekraft_coupon");
      }
    } catch (error) {
      console.error("Failed to save cart:", error);
    }
  }, [cart, couponCode, isHydrated]);

  const addToCart = (item: CartItem) => {
    if (!isValidCartItem(item)) return;

    setCart((prev) => {
      const existing = prev.find((i) => i.id === item.id);

      if (existing) {
        return prev.map((i) =>
          i.id === item.id
            ? { ...i, quantity: Math.min(99, i.quantity + item.quantity) }
            : i
        );
      }

      return [...prev, item];
    });

    setIsCartOpen(true);
  };

  const removeFromCart = (id: string) => {
    setCart((prev) => prev.filter((i) => i.id !== id));
  };

  const updateQuantity = (id: string, quantity: number) => {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return;

    setCart((prev) =>
      prev.map((i) => (i.id === id ? { ...i, quantity } : i))
    );
  };

  const clearCart = () => {
    setCart([]);
    setCouponCode(null);
  };

  const applyCoupon = (code: string): boolean => {
    const matched = getCouponByCode(code);
    if (!matched) {
      return false;
    }
    setCouponCode(matched.code);
    return true;
  };

  const removeCoupon = () => setCouponCode(null);

  const cartTotal = cart.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );

  return (
    <CartContext.Provider
      value={{
        cart,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        isCartOpen,
        setIsCartOpen,
        cartTotal,
        couponCode,
        applyCoupon,
        removeCoupon,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);

  if (context === undefined) {
    throw new Error("useCart must be used within a CartProvider");
  }

  return context;
}
