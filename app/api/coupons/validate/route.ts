import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import connectToDatabase from "@/lib/db";
import { getCouponByCode } from "@/lib/coupons";
import {
  assertCouponNotUsed,
  CouponAlreadyUsedError,
} from "@/lib/coupon-redemption";
import { cleanupExpiredCouponReservations } from "@/lib/inventory";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const userId =
      session?.user?.id && Types.ObjectId.isValid(session.user.id)
        ? session.user.id
        : undefined;

    if (!userId) {
      return NextResponse.json(
        {
          valid: false,
          requiresAuth: true,
          error: "Please sign in to apply a coupon code.",
        },
        { status: 401 }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { valid: false, error: "Invalid request body." },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { valid: false, error: "Invalid request." },
        { status: 400 }
      );
    }

    const rawCouponCode = (body as Record<string, unknown>).couponCode;
    if (
      typeof rawCouponCode !== "string" ||
      rawCouponCode.trim().length === 0 ||
      rawCouponCode.length > 50
    ) {
      return NextResponse.json(
        { valid: false, error: "Please enter a valid coupon code." },
        { status: 400 }
      );
    }

    const coupon = getCouponByCode(rawCouponCode);
    if (!coupon) {
      return NextResponse.json(
        { valid: false, error: "Invalid coupon code." },
        { status: 400 }
      );
    }

    const accountEmail =
      typeof session?.user?.email === "string"
        ? session.user.email.trim().toLowerCase()
        : undefined;

    await connectToDatabase();

    await cleanupExpiredCouponReservations(coupon.code, {
      userId,
      accountEmail,
    });

    await assertCouponNotUsed(coupon.code, {
      userId,
      accountEmail,
    });

    return NextResponse.json({
      valid: true,
      couponCode: coupon.code,
      discountRupees: coupon.discountRupees,
    });
  } catch (error: unknown) {
    if (error instanceof CouponAlreadyUsedError) {
      return NextResponse.json(
        { valid: false, error: error.message },
        { status: error.statusCode }
      );
    }

    console.error("Coupon validation error:", error);
    return NextResponse.json(
      { valid: false, error: "Unable to validate coupon right now." },
      { status: 500 }
    );
  }
}
