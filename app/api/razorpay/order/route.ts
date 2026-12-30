import { NextResponse } from "next/server";
import crypto from "crypto";
import { Types } from "mongoose";
import { getServerSession } from "next-auth";
import Razorpay from "razorpay";
import { authOptions } from "@/lib/auth";
import Order from "@/models/Order";
import {
  reserveInventory,
  releaseInventory,
  cleanupExpiredReservations,
  cleanupExpiredCouponReservations,
} from "@/lib/inventory";
import { getCouponByCode, type CouponCode } from "@/lib/coupons";
import { CouponAlreadyUsedError } from "@/lib/coupon-redemption";
import type { IShippingDetails } from "@/models/Order";

type CartInput = {
  id: string;
  quantity: number;
};

function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

function validateShippingDetails(
  value: unknown
): IShippingDetails | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const shipping = value as Record<string, unknown>;

  const fields = [
    "name",
    "email",
    "phone",
    "address",
    "city",
    "state",
    "pincode",
  ] as const;

  for (const field of fields) {
    if (
      typeof shipping[field] !== "string" ||
      !shipping[field].trim() ||
      shipping[field].length > 500
    ) {
      return null;
    }
  }

  const email = (shipping.email as string).trim().toLowerCase();
  const phone = normalizeIndianPhone(shipping.phone as string);
  const pincode = (shipping.pincode as string).trim();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return null;
  }

  if (!/^[6-9]\d{9}$/.test(phone)) {
    return null;
  }

  if (!/^\d{6}$/.test(pincode)) {
    return null;
  }

  return {
    name: (shipping.name as string).trim(),
    email,
    phone,
    address: (shipping.address as string).trim(),
    city: (shipping.city as string).trim(),
    state: (shipping.state as string).trim(),
    pincode,
  };
}

function createCancelToken(
  razorpayOrderId: string,
  dbOrderId: string,
  secret: string
): string {
  return crypto
    .createHmac("sha256", secret)
    .update(`cancel:${razorpayOrderId}:${dbOrderId}`)
    .digest("hex");
}

export async function POST(req: Request) {
  let reservationId: string | null = null;

  try {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
      return NextResponse.json(
        { error: "Payment service is not configured" },
        { status: 503 }
      );
    }

    let body: unknown;

    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid request" },
        { status: 400 }
      );
    }

    const requestBody = body as Record<string, unknown>;
    const cart = requestBody.cart;

    if (!Array.isArray(cart) || cart.length === 0 || cart.length > 20) {
      return NextResponse.json(
        { error: "Invalid cart" },
        { status: 400 }
      );
    }

    const items: CartInput[] = [];

    for (const item of cart) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return NextResponse.json(
          { error: "Invalid cart item" },
          { status: 400 }
        );
      }

      const cartItem = item as Record<string, unknown>;

      if (
        typeof cartItem.id !== "string" ||
        !/^[a-f\d]{24}$/i.test(cartItem.id) ||
        !Number.isInteger(cartItem.quantity) ||
        (cartItem.quantity as number) < 1 ||
        (cartItem.quantity as number) > 99
      ) {
        return NextResponse.json(
          { error: "Invalid product or quantity" },
          { status: 400 }
        );
      }

      items.push({
        id: cartItem.id,
        quantity: cartItem.quantity as number,
      });
    }

    const shippingDetails = validateShippingDetails(
      requestBody.shippingDetails
    );

    if (!shippingDetails) {
      return NextResponse.json(
        { error: "Please check your shipping details (valid email, 10-digit mobile number, and 6-digit PIN code)." },
        { status: 400 }
      );
    }

    const rawCouponCode = requestBody.couponCode;
    let appliedCouponCode: CouponCode | undefined;

    if (
      rawCouponCode !== undefined &&
      rawCouponCode !== null &&
      rawCouponCode !== ""
    ) {
      if (typeof rawCouponCode !== "string" || rawCouponCode.length > 50) {
        return NextResponse.json(
          { error: "Invalid coupon code.", couponError: true },
          { status: 400 }
        );
      }

      const coupon = getCouponByCode(rawCouponCode);
      if (!coupon) {
        return NextResponse.json(
          { error: "Invalid coupon code.", couponError: true },
          { status: 400 }
        );
      }
      appliedCouponCode = coupon.code;
    }

    const session = await getServerSession(authOptions);
    const sessionUserId =
      session?.user?.id && Types.ObjectId.isValid(session.user.id)
        ? session.user.id
        : undefined;
    const sessionUserEmail =
      typeof session?.user?.email === "string"
        ? session.user.email.trim().toLowerCase()
        : undefined;

    if (appliedCouponCode && !sessionUserId) {
      return NextResponse.json(
        {
          error: "Please sign in to apply or use a coupon code.",
          couponError: true,
          requiresAuth: true,
        },
        { status: 401 }
      );
    }

    // Reclaim a small batch of expired reservations before reserving stock.
    try {
      await cleanupExpiredReservations(5);
      if (appliedCouponCode && sessionUserId) {
        await cleanupExpiredCouponReservations(appliedCouponCode, {
          userId: sessionUserId,
          accountEmail: sessionUserEmail,
          shippingEmail: shippingDetails.email,
          shippingPhone: shippingDetails.phone,
        });
      }
    } catch (cleanupError) {
      console.error("Opportunistic reservation cleanup failed:", cleanupError);
    }

    // Reserve stock and create the database order atomically.
    const reservation = await reserveInventory({
      items,
      shippingDetails,
      couponCode: appliedCouponCode,
      userId: sessionUserId,
      accountEmail: sessionUserEmail,
    });

    reservationId = reservation.orderId;

    // Create the Razorpay order outside the MongoDB transaction.
    const razorpay = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });

    const razorpayOrder = await razorpay.orders.create({
      amount: reservation.amountPaise,
      currency: "INR",
      receipt: `sk_${reservation.orderId}`,
    });

    // Link the Razorpay order to the reservation.
    // Refuse to link if the reservation has already expired.
    const linkedOrder = await Order.findOneAndUpdate(
      {
        _id: reservation.orderId,
        reservationStatus: "reserved",
        expiresAt: { $gt: new Date() },
        razorpay_order_id: { $exists: false },
      },
      {
        $set: {
          razorpay_order_id: razorpayOrder.id,
        },
      },
      { returnDocument: "after" }
    );

    if (!linkedOrder) {
      await releaseInventory(reservation.orderId, "released");
      reservationId = null;

      return NextResponse.json(
        { error: "Your reservation expired. Please try checkout again." },
        { status: 409 }
      );
    }

    const cancelToken = createCancelToken(
      razorpayOrder.id,
      reservation.orderId,
      keySecret
    );

    return NextResponse.json({
      orderId: razorpayOrder.id,
      dbOrderId: reservation.orderId,
      cancelToken,
      amount: reservation.amountPaise,
      currency: "INR",
      expiresAt: reservation.expiresAt,
    });
  } catch (error: unknown) {
    console.error("Error creating Razorpay order:", error);

    // If checkout failed after reserving stock, release it.
    if (reservationId) {
      try {
        await releaseInventory(reservationId, "released");
      } catch (releaseError) {
        console.error(
          "CRITICAL: Could not release inventory reservation:",
          releaseError
        );
      }
    }

    if (error instanceof CouponAlreadyUsedError) {
      return NextResponse.json(
        { error: error.message, couponError: true },
        { status: error.statusCode }
      );
    }

    const message = error instanceof Error ? error.message : "";
    const errorCode =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    const errorName = error instanceof Error ? error.name : "";

    if (
      errorCode === "ENOTFOUND" ||
      errorCode === "ECONNREFUSED" ||
      errorName === "MongoServerSelectionError" ||
      errorName === "MongoNetworkError" ||
      message.includes("querySrv") ||
      message.includes("MONGODB_URI")
    ) {
      return NextResponse.json(
        { error: "Database connection unavailable. Please try again shortly." },
        { status: 503 }
      );
    }

    if (
      message.startsWith("Insufficient stock") ||
      message.includes("no longer available")
    ) {
      return NextResponse.json(
        { error: message },
        { status: 409 }
      );
    }

    if (
      message === "Invalid cart item." ||
      message === "Your cart is empty." ||
      message.startsWith("Maximum quantity") ||
      message.startsWith("Too many different products")
    ) {
      return NextResponse.json(
        { error: message },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: "Unable to create payment order" },
      { status: 500 }
    );
  }
}
