"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { X, Minus, Plus, ShoppingBag, Tag } from "lucide-react";
import Image from "next/image";
import Script from "next/script";
import { getSafeImageSrc } from "@/lib/image-url";
import { calculateOrderTotals, getCouponByCode } from "@/lib/coupons";

interface RazorpayPaymentResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayFailureResponse {
  error?: {
    description?: string;
  };
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  handler: (response: RazorpayPaymentResponse) => void | Promise<void>;
  modal?: {
    ondismiss?: () => void | Promise<void>;
  };
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  theme?: {
    color?: string;
  };
}

interface RazorpayInstance {
  open: () => void;
  on: (
    event: "payment.failed",
    handler: (response: RazorpayFailureResponse) => void
  ) => void;
}

interface RazorpayConstructor {
  new (options: RazorpayOptions): RazorpayInstance;
}

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

export function CartDrawer() {
  const {
    cart,
    isCartOpen,
    setIsCartOpen,
    updateQuantity,
    removeFromCart,
    cartTotal,
    clearCart,
    couponCode,
    applyCoupon,
    removeCoupon,
  } = useCart();

  const orderTotals = calculateOrderTotals(
    Math.round(cartTotal * 100),
    couponCode
  );
  const taxAmount = orderTotals.gstPaise / 100;
  const discountAmount = orderTotals.discountPaise / 100;
  const finalTotal = orderTotals.totalPaise / 100;

  const { data: session, status: sessionStatus } = useSession();

  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [step, setStep] = useState<"cart" | "shipping">("cart");
  const [couponInput, setCouponInput] = useState("");
  const [couponError, setCouponError] = useState("");
  const [couponNeedsAuth, setCouponNeedsAuth] = useState(false);
  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [checkoutCouponError, setCheckoutCouponError] = useState(false);
  const [checkoutNeedsAuth, setCheckoutNeedsAuth] = useState(false);
  const [checkoutSuccess, setCheckoutSuccess] = useState("");
  const [shippingDetails, setShippingDetails] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
  });

  const handleClose = () => {
    setIsCartOpen(false);
    setTimeout(() => {
      setStep("cart");
      setCheckoutError("");
      setCheckoutCouponError(false);
      setCheckoutNeedsAuth(false);
      setCheckoutSuccess("");
    }, 300);
  };

  useEffect(() => {
    if (!isCartOpen || !couponCode || sessionStatus === "loading") {
      return;
    }

    if (sessionStatus === "unauthenticated") {
      removeCoupon();
      return;
    }

    let cancelled = false;

    const verifySavedCoupon = async () => {
      try {
        const res = await fetch("/api/coupons/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ couponCode }),
        });

        if (!res.ok && !cancelled) {
          const data = (await res.json().catch(() => ({}))) as {
            error?: string;
            requiresAuth?: boolean;
          };
          removeCoupon();
          setCouponError(data.error || "Coupon could not be applied.");
          setCouponNeedsAuth(Boolean(data.requiresAuth) || res.status === 401);
        }
      } catch {
        // Defer to checkout validation if network check fails transiently.
      }
    };

    void verifySavedCoupon();

    return () => {
      cancelled = true;
    };
  }, [isCartOpen, couponCode, sessionStatus, removeCoupon]);

  const handleCouponInputChange = (value: string) => {
    setCouponInput(value);
    setCouponError("");
    setCouponNeedsAuth(false);

    if (!value.trim()) {
      removeCoupon();
    }
  };

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = couponInput.trim();
    if (!trimmed) {
      removeCoupon();
      setCouponError("Please enter a coupon code.");
      setCouponNeedsAuth(false);
      return;
    }

    const matched = getCouponByCode(trimmed);
    if (!matched) {
      removeCoupon();
      setCouponError("Invalid coupon code.");
      setCouponNeedsAuth(false);
      return;
    }

    if (sessionStatus !== "authenticated" || !session?.user) {
      removeCoupon();
      setCouponError("Please sign in to apply a coupon code.");
      setCouponNeedsAuth(true);
      return;
    }

    try {
      setIsValidatingCoupon(true);
      setCouponError("");
      setCouponNeedsAuth(false);

      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ couponCode: matched.code }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        valid?: boolean;
        couponCode?: string;
        error?: string;
        requiresAuth?: boolean;
      };

      if (!res.ok || !data.valid) {
        removeCoupon();
        setCouponError(data.error || "Unable to apply coupon.");
        setCouponNeedsAuth(Boolean(data.requiresAuth) || res.status === 401);
        return;
      }

      applyCoupon(data.couponCode ?? matched.code);
      setCouponInput(data.couponCode ?? matched.code);
      setCouponError("");
      setCouponNeedsAuth(false);
    } catch {
      setCouponError("Unable to validate coupon right now. Please try again.");
    } finally {
      setIsValidatingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    removeCoupon();
    setCouponInput("");
    setCouponError("");
    setCouponNeedsAuth(false);
    setCheckoutError("");
    setCheckoutCouponError(false);
    setCheckoutNeedsAuth(false);
  };

  const validateForm = (): string | null => {
    const { name, email, phone, address, city, state, pincode } =
      shippingDetails;
    if (!name.trim()) return "Please enter your full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return "Please enter a valid email address.";
    }
    const normalizedPhone = normalizePhoneDigits(phone);
    if (!/^[6-9]\d{9}$/.test(normalizedPhone)) {
      return "Please enter a valid 10-digit Indian mobile number.";
    }
    if (!address.trim()) return "Please enter your full delivery address.";
    if (!city.trim() || !state.trim()) {
      return "Please enter your city and state.";
    }
    if (!/^\d{6}$/.test(pincode.trim())) {
      return "Please enter a valid 6-digit PIN code.";
    }
    return null;
  };

  const handleCheckout = async () => {
    setCheckoutError("");
    setCheckoutCouponError(false);
    setCheckoutNeedsAuth(false);
    setCheckoutSuccess("");

    const validationError = validateForm();
    if (validationError) {
      setCheckoutError(validationError);
      return;
    }

    const razorpayKey = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    if (!razorpayKey) {
      setCheckoutError("Payment gateway is not configured.");
      return;
    }

    if (!window.Razorpay) {
      setCheckoutError(
        "Payment gateway is still loading. Please try again in a moment."
      );
      return;
    }

    try {
      setIsCheckingOut(true);

      const res = await fetch("/api/razorpay/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: finalTotal,
          cart,
          shippingDetails,
          ...(orderTotals.appliedCoupon
            ? { couponCode: orderTotals.appliedCoupon }
            : {}),
        }),
      });

      if (!res.ok) {
        let errorMsg = "Unable to create payment order";
        let isCouponErr = false;
        let requiresAuth = false;
        try {
          const errorData = (await res.json()) as {
            error?: string;
            couponError?: boolean;
            requiresAuth?: boolean;
          };
          errorMsg = errorData.error || errorMsg;
          isCouponErr = Boolean(errorData.couponError);
          requiresAuth = Boolean(errorData.requiresAuth) || res.status === 401;
        } catch {
          // Use default message if response body is not JSON
        }
        setCheckoutError(errorMsg);
        setCheckoutCouponError(isCouponErr);
        setCheckoutNeedsAuth(requiresAuth);
        setIsCheckingOut(false);
        return;
      }

      const { orderId, dbOrderId, cancelToken, amount, currency } =
        (await res.json()) as {
          orderId: string;
          dbOrderId: string;
          cancelToken?: string;
          amount: number;
          currency: string;
        };

      let paymentHandled = false;

      const releaseReservation = async () => {
        if (!cancelToken) return;
        try {
          await fetch("/api/razorpay/cancel", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ orderId, dbOrderId, cancelToken }),
          });
        } catch {
          // Cron cleanup will release the reservation on expiry.
        }
      };

      const options: RazorpayOptions = {
        key: razorpayKey,
        amount,
        currency,
        name: "Sareekraft",
        description: "Sareekraft Order Payment",
        order_id: orderId,
        handler: async function (response: RazorpayPaymentResponse) {
          paymentHandled = true;
          try {
            const verifyRes = await fetch("/api/razorpay/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(response),
            });

            if (verifyRes.ok) {
              clearCart();
              setCouponInput("");
              setCouponError("");
              setCheckoutSuccess(
                "Payment successful! Thank you for shopping with Sareekraft."
              );
              setStep("cart");
            } else {
              const verifyData = (await verifyRes.json().catch(() => ({}))) as {
                error?: string;
              };
              setCheckoutError(
                verifyData.error || "Payment verification failed."
              );
            }
          } catch {
            setCheckoutError(
              "Unable to verify payment right now. If charged, our team will reconcile your order shortly."
            );
          } finally {
            setIsCheckingOut(false);
          }
        },
        modal: {
          ondismiss: async function () {
            if (!paymentHandled) {
              await releaseReservation();
              setIsCheckingOut(false);
            }
          },
        },
        prefill: {
          name: shippingDetails.name.trim(),
          email: shippingDetails.email.trim(),
          contact: normalizePhoneDigits(shippingDetails.phone),
        },
        theme: {
          color: "#d97706",
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", async (failure: RazorpayFailureResponse) => {
        paymentHandled = true;
        await releaseReservation();
        setCheckoutError(
          failure.error?.description ||
            "Payment failed. Please try again."
        );
        setIsCheckingOut(false);
      });
      rzp.open();
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Network error while starting checkout. Please try again.";
      setCheckoutError(message);
      setIsCheckingOut(false);
    }
  };

  return (
    <>
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        strategy="afterInteractive"
      />
      {isCartOpen && (
        <div className="fixed inset-0 z-[100] flex justify-end">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
            onClick={handleClose}
          />

          {/* Drawer */}
          <div className="relative w-full max-w-md bg-white dark:bg-gray-950 shadow-2xl h-full flex flex-col animate-in slide-in-from-right duration-300">
            <div className="flex items-center justify-between p-6 border-b border-gray-100 dark:border-gray-800">
              <h2 className="text-xl font-medium flex items-center gap-2">
                <ShoppingBag className="h-5 w-5" /> Your Cart
              </h2>
              <button
                type="button"
                aria-label="Close cart"
                onClick={handleClose}
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {checkoutSuccess && (
                <div className="mb-4 rounded-lg bg-green-50 dark:bg-green-900/20 p-4 text-sm text-green-800 dark:text-green-300">
                  {checkoutSuccess}
                </div>
              )}

              {checkoutError && (
                <div className="mb-4 rounded-lg bg-red-50 dark:bg-red-900/20 p-4 text-sm text-red-800 dark:text-red-300 space-y-2">
                  <p>{checkoutError}</p>
                  {(checkoutCouponError || checkoutNeedsAuth) && (
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      {checkoutNeedsAuth && (
                        <Link
                          href="/login"
                          onClick={handleClose}
                          className="text-xs font-semibold underline text-amber-700 dark:text-amber-400"
                        >
                          Sign in
                        </Link>
                      )}
                      {checkoutCouponError && orderTotals.appliedCoupon && (
                        <button
                          type="button"
                          onClick={handleRemoveCoupon}
                          className="text-xs font-semibold underline hover:no-underline"
                        >
                          Remove coupon ({orderTotals.appliedCoupon})
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {step === "cart" ? (
                cart.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-gray-500 dark:text-gray-400 space-y-4">
                    <ShoppingBag className="h-16 w-16 opacity-20" />
                    <p>Your cart is empty.</p>
                    <button
                      type="button"
                      onClick={handleClose}
                      className="text-amber-600 font-medium hover:underline"
                    >
                      Continue Shopping
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {cart.map((item) => (
                      <div
                        key={item.id}
                        className="flex gap-4 border-b border-gray-100 dark:border-gray-800 pb-6"
                      >
                        <div className="h-24 w-20 relative rounded-md overflow-hidden bg-gray-100 dark:bg-gray-900 flex-shrink-0">
                          <Image
                            src={getSafeImageSrc(item.image, item.id)}
                            alt={item.title}
                            fill
                            sizes="80px"
                            className="object-cover"
                            unoptimized={item.image.startsWith("/api/products/")}
                          />
                        </div>
                        <div className="flex flex-col flex-1 justify-between">
                          <div>
                            <h3 className="font-medium text-gray-900 dark:text-white line-clamp-2 text-sm">
                              {item.title}
                            </h3>
                            <p className="text-gray-500 dark:text-gray-400 text-sm mt-1">
                              ₹{item.price.toLocaleString()}
                            </p>
                          </div>
                          <div className="flex items-center justify-between mt-2">
                            <div className="flex items-center border border-gray-200 dark:border-gray-700 rounded-md">
                              <button
                                type="button"
                                aria-label={`Decrease quantity of ${item.title}`}
                                onClick={() =>
                                  updateQuantity(item.id, item.quantity - 1)
                                }
                                className="px-2 py-1 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="text-sm w-8 text-center">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                aria-label={`Increase quantity of ${item.title}`}
                                onClick={() =>
                                  updateQuantity(item.id, item.quantity + 1)
                                }
                                className="px-2 py-1 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeFromCart(item.id)}
                              className="text-xs text-red-500 hover:text-red-700 transition-colors font-medium"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                <form
                  id="checkout-shipping-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleCheckout();
                  }}
                  className="space-y-4"
                >
                  <h3 className="font-medium text-lg mb-4">Shipping Details</h3>
                  <div className="space-y-3">
                    <input
                      type="text"
                      placeholder="Full Name"
                      required
                      className="w-full p-3 border border-gray-200 dark:border-gray-800 rounded-lg dark:bg-gray-900"
                      value={shippingDetails.name}
                      onChange={(e) =>
                        setShippingDetails({
                          ...shippingDetails,
                          name: e.target.value,
                        })
                      }
                    />
                    <input
                      type="email"
                      placeholder="Email Address"
                      required
                      className="w-full p-3 border border-gray-200 dark:border-gray-800 rounded-lg dark:bg-gray-900"
                      value={shippingDetails.email}
                      onChange={(e) =>
                        setShippingDetails({
                          ...shippingDetails,
                          email: e.target.value,
                        })
                      }
                    />
                    <input
                      type="tel"
                      placeholder="10-digit Mobile Number"
                      required
                      className="w-full p-3 border border-gray-200 dark:border-gray-800 rounded-lg dark:bg-gray-900"
                      value={shippingDetails.phone}
                      onChange={(e) =>
                        setShippingDetails({
                          ...shippingDetails,
                          phone: e.target.value,
                        })
                      }
                    />
                    <textarea
                      placeholder="Full Address"
                      required
                      className="w-full p-3 border border-gray-200 dark:border-gray-800 rounded-lg dark:bg-gray-900 h-24 resize-none"
                      value={shippingDetails.address}
                      onChange={(e) =>
                        setShippingDetails({
                          ...shippingDetails,
                          address: e.target.value,
                        })
                      }
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        placeholder="City"
                        required
                        className="w-full p-3 border border-gray-200 dark:border-gray-800 rounded-lg dark:bg-gray-900"
                        value={shippingDetails.city}
                        onChange={(e) =>
                          setShippingDetails({
                            ...shippingDetails,
                            city: e.target.value,
                          })
                        }
                      />
                      <input
                        type="text"
                        placeholder="State"
                        required
                        className="w-full p-3 border border-gray-200 dark:border-gray-800 rounded-lg dark:bg-gray-900"
                        value={shippingDetails.state}
                        onChange={(e) =>
                          setShippingDetails({
                            ...shippingDetails,
                            state: e.target.value,
                          })
                        }
                      />
                    </div>
                    <input
                      type="text"
                      placeholder="6-digit PIN Code"
                      required
                      maxLength={6}
                      className="w-full p-3 border border-gray-200 dark:border-gray-800 rounded-lg dark:bg-gray-900"
                      value={shippingDetails.pincode}
                      onChange={(e) =>
                        setShippingDetails({
                          ...shippingDetails,
                          pincode: e.target.value,
                        })
                      }
                    />
                  </div>
                </form>
              )}
            </div>

            {cart.length > 0 && (
              <div className="border-t border-gray-100 dark:border-gray-800 p-6 bg-gray-50 dark:bg-gray-950">
                {step === "cart" && (
                  <div className="mb-4 pb-4 border-b border-gray-200 dark:border-gray-800">
                    <form onSubmit={handleApplyCoupon} className="flex gap-2">
                      <input
                        type="text"
                        aria-label="Coupon code"
                        placeholder="Enter coupon code"
                        value={couponInput}
                        onChange={(e) => handleCouponInputChange(e.target.value)}
                        className="flex-1 px-3 py-2 text-sm uppercase border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white placeholder:normal-case focus:outline-none focus:ring-2 focus:ring-amber-600/40"
                      />
                      <button
                        type="submit"
                        disabled={isValidatingCoupon}
                        className="px-4 py-2 text-sm font-medium rounded-lg bg-gray-900 hover:bg-gray-800 dark:bg-gray-800 dark:hover:bg-gray-700 text-white transition-colors disabled:opacity-50"
                      >
                        {isValidatingCoupon ? "Checking..." : "Apply"}
                      </button>
                    </form>
                    {couponError && (
                      <p className="mt-1.5 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
                        <span>{couponError}</span>
                        {couponNeedsAuth && (
                          <Link
                            href="/login"
                            onClick={handleClose}
                            className="font-semibold underline text-amber-700 dark:text-amber-400"
                          >
                            Sign in
                          </Link>
                        )}
                      </p>
                    )}
                    {orderTotals.appliedCoupon && (
                      <div className="mt-2 flex items-center justify-between text-xs text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-900/20 px-3 py-1.5 rounded-md">
                        <span className="flex items-center gap-1.5 font-medium">
                          <Tag className="h-3.5 w-3.5" />
                          {orderTotals.appliedCoupon} applied (-₹
                          {discountAmount.toLocaleString()})
                        </span>
                        <button
                          type="button"
                          onClick={handleRemoveCoupon}
                          className="text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 font-medium"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-between text-base font-medium mb-2">
                  <span>Subtotal</span>
                  <span>₹{cartTotal.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-base font-medium text-gray-600 dark:text-gray-400 mb-2">
                  <span>Tax (5% GST)</span>
                  <span>₹{taxAmount.toLocaleString()}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-base font-medium text-green-600 dark:text-green-400 mb-2">
                    <span>Coupon Discount ({orderTotals.appliedCoupon})</span>
                    <span>-₹{discountAmount.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between text-lg font-bold mb-6 border-t border-gray-200 dark:border-gray-700 pt-4 mt-2">
                  <span>Total</span>
                  <span>₹{finalTotal.toLocaleString()}</span>
                </div>

                {step === "cart" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCheckoutError("");
                      setCheckoutSuccess("");
                      setCouponError("");
                      if (!orderTotals.appliedCoupon) {
                        setCouponInput("");
                      }
                      setStep("shipping");
                    }}
                    className="w-full bg-amber-600 hover:bg-amber-700 text-white py-4 rounded-full font-medium transition-colors shadow-md shadow-amber-600/20"
                  >
                    Proceed to Checkout
                  </button>
                ) : (
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutError("");
                        setStep("cart");
                      }}
                      className="w-1/3 bg-gray-200 hover:bg-gray-300 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-900 dark:text-white py-4 rounded-full font-medium transition-colors"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      form="checkout-shipping-form"
                      disabled={isCheckingOut}
                      className="w-2/3 bg-amber-600 hover:bg-amber-700 text-white py-4 rounded-full font-medium transition-colors shadow-md shadow-amber-600/20 disabled:opacity-50"
                    >
                      {isCheckingOut ? "Processing..." : "Pay with Razorpay"}
                    </button>
                  </div>
                )}
                <div className="mt-4 flex justify-center text-sm text-gray-500">
                  <span className="flex items-center gap-2">
                    Secured by Razorpay
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
