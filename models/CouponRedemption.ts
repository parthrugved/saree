import mongoose, { Schema, Document, Model, Types } from "mongoose";
import type { CouponCode } from "@/lib/coupons";

export type CouponRedemptionStatus = "reserved" | "paid";

export interface ICouponRedemption extends Document {
  couponCode: CouponCode;
  identityKey: string;
  orderId: Types.ObjectId;
  userId?: Types.ObjectId;
  status: CouponRedemptionStatus;
  expiresAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const CouponRedemptionSchema = new Schema(
  {
    couponCode: {
      type: String,
      required: true,
      enum: ["WELCOME100", "COMBO300", "REFER150"],
    },
    identityKey: {
      type: String,
      required: true,
      trim: true,
    },
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      index: true,
      sparse: true,
    },
    status: {
      type: String,
      enum: ["reserved", "paid"],
      default: "reserved",
      required: true,
    },
    expiresAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

// Guarantees at most one active or paid redemption per coupon per identity key.
CouponRedemptionSchema.index(
  { couponCode: 1, identityKey: 1 },
  { unique: true }
);

const CouponRedemption: Model<ICouponRedemption> =
  mongoose.models.CouponRedemption ||
  mongoose.model<ICouponRedemption>("CouponRedemption", CouponRedemptionSchema);

export default CouponRedemption;
