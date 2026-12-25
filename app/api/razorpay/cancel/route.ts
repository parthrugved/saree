import { NextResponse } from "next/server";
import crypto from "crypto";
import Razorpay from "razorpay";
import connectToDatabase from "@/lib/db";
import Order from "@/models/Order";
import { releaseInventory } from "@/lib/inventory";

export async function POST(req: Request) {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    return NextResponse.json(
      { error: "Payment service is not configured" },
      { status: 503 }
    );
  }

  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const { orderId, dbOrderId, cancelToken } = body as Record<string, unknown>;

    if (
      typeof orderId !== "string" ||
      typeof dbOrderId !== "string" ||
      typeof cancelToken !== "string" ||
      !/^order_[a-zA-Z0-9]+$/.test(orderId) ||
      !/^[a-f\d]{24}$/i.test(dbOrderId) ||
      !/^[a-f\d]{64}$/i.test(cancelToken)
    ) {
      return NextResponse.json({ error: "Invalid parameters" }, { status: 400 });
    }

    const expectedToken = crypto
      .createHmac("sha256", keySecret)
      .update(`cancel:${orderId}:${dbOrderId}`)
      .digest();
    const receivedToken = Buffer.from(cancelToken, "hex");

    if (
      receivedToken.length !== expectedToken.length ||
      !crypto.timingSafeEqual(receivedToken, expectedToken)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const paymentsResponse = await razorpay.orders.fetchPayments(orderId);
    const hasCompletedOrAuthorized = paymentsResponse.items.some(
      (p) => p.status === "captured" || p.status === "authorized"
    );

    if (hasCompletedOrAuthorized) {
      return NextResponse.json(
        { error: "Payment already initiated for this order" },
        { status: 409 }
      );
    }

    await connectToDatabase();

    const order = await Order.findOne({
      _id: dbOrderId,
      razorpay_order_id: orderId,
      status: "created",
      reservationStatus: "reserved",
    })
      .select("_id")
      .lean();

    if (!order) {
      return NextResponse.json({ released: false });
    }

    const released = await releaseInventory(dbOrderId, "released");
    return NextResponse.json({ released });
  } catch (error: unknown) {
    console.error("Error releasing cancelled order:", error);
    return NextResponse.json(
      { error: "Unable to release reservation" },
      { status: 500 }
    );
  }
}
