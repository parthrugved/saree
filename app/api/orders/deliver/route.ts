import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import connectToDatabase from "@/lib/db";
import Order from "@/models/Order";
import mongoose from "mongoose";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user || session.user.role !== "admin") {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 403 }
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

    const orderId =
      body && typeof body === "object" && !Array.isArray(body)
        ? (body as Record<string, unknown>).orderId
        : null;

    if (
      typeof orderId !== "string" ||
      !mongoose.Types.ObjectId.isValid(orderId)
    ) {
      return NextResponse.json(
        { error: "Invalid order ID" },
        { status: 400 }
      );
    }

    await connectToDatabase();

    const existingOrder = await Order.findById(orderId);
    if (!existingOrder) {
      return NextResponse.json(
        { error: "Order not found" },
        { status: 404 }
      );
    }

    if (existingOrder.status === "delivered") {
      return NextResponse.json(
        { message: "Order already marked as delivered" },
        { status: 200 }
      );
    }

    if (existingOrder.status !== "paid") {
      return NextResponse.json(
        { error: "Only paid orders can be marked as delivered" },
        { status: 409 }
      );
    }

    existingOrder.status = "delivered";
    await existingOrder.save();

    return NextResponse.json(
      { message: "Order marked as delivered" },
      { status: 200 }
    );
  } catch (error: unknown) {
    console.error("Error marking order as delivered:", error);

    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
