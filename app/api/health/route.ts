import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const timestamp = new Date().toISOString();

  try {
    await connectToDatabase();

    if (mongoose.connection.db) {
      await mongoose.connection.db.admin().ping();
    }

    return NextResponse.json(
      { status: "ok", database: "connected", timestamp },
      { status: 200 }
    );
  } catch (error: unknown) {
    console.error("Health check failed:", error);
    return NextResponse.json(
      { status: "degraded", database: "disconnected", timestamp },
      { status: 503 }
    );
  }
}
