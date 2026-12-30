import mongoose, { ClientSession, Types } from "mongoose";
import connectToDatabase from "@/lib/db";
import Product from "@/models/Product";
import Order, {
  IOrderItem,
  IShippingDetails,
  ReservationStatus,
} from "@/models/Order";
import { calculateOrderTotals, type CouponCode } from "@/lib/coupons";
import {
  buildCouponIdentity,
  claimCouponRedemption,
  releaseCouponRedemption,
  type CouponIdentityInput,
} from "@/lib/coupon-redemption";
import CouponRedemption from "@/models/CouponRedemption";
import { getProductImageSrc } from "@/lib/image-url";

const RESERVATION_DURATION_MS = 15 * 60 * 1000;

type RequestedItem = {
  id: string;
  quantity: number;
};

type ReserveInventoryInput = {
  items: RequestedItem[];
  shippingDetails: IShippingDetails;
  couponCode?: CouponCode;
  userId?: string;
  accountEmail?: string;
};

type ReservationResult = {
  orderId: string;
  amountPaise: number;
  discountPaise: number;
  couponCode: string | null;
  expiresAt: Date;
  items: IOrderItem[];
};

function isTransactionErrorMatch(err: unknown, depth = 0): boolean {
  if (!err || typeof err !== "object" || depth > 4) return false;
  const record = err as {
    code?: unknown;
    codeName?: unknown;
    message?: unknown;
    errmsg?: unknown;
    originalError?: unknown;
    cause?: unknown;
    errorResponse?: unknown;
  };
  if (record.code === 20 || record.codeName === "IllegalOperation") {
    return true;
  }
  const text = `${typeof record.message === "string" ? record.message : ""} ${typeof record.errmsg === "string" ? record.errmsg : ""}`;
  if (
    text.includes("Transaction numbers are only allowed on a replica set") ||
    text.includes("does not support retryable writes")
  ) {
    return true;
  }
  return (
    isTransactionErrorMatch(record.originalError, depth + 1) ||
    isTransactionErrorMatch(record.cause, depth + 1) ||
    isTransactionErrorMatch(record.errorResponse, depth + 1)
  );
}

export function isTransactionUnsupportedError(error: unknown): boolean {
  return isTransactionErrorMatch(error);
}

export async function supportsMongoTransactions(): Promise<boolean> {
  try {
    const db = mongoose.connection.db;
    if (!db) return true;
    const hello = await db.admin().command({ hello: 1 });
    return Boolean(hello?.setName || hello?.msg === "isdbgrid");
  } catch {
    return true;
  }
}

async function executeReserveInventory(
  quantities: Map<string, number>,
  shippingDetails: IShippingDetails,
  couponCode: CouponCode | undefined,
  userId: string | undefined,
  accountEmail: string | undefined,
  session: ClientSession | null
): Promise<ReservationResult> {
  const productIds = [...quantities.keys()].map(
    (id) => new Types.ObjectId(id)
  );

  const query = Product.find({ _id: { $in: productIds } });
  const products = session ? await query.session(session) : await query;

  if (products.length !== quantities.size) {
    throw new Error("One or more products are no longer available.");
  }

  const orderId = new Types.ObjectId();
  const orderItems: IOrderItem[] = [];
  const decremented: Array<{ id: Types.ObjectId; quantity: number }> = [];
  let subtotalPaise = 0;

  for (const product of products) {
    const id = product._id.toString();
    const quantity = quantities.get(id);

    if (!quantity) {
      throw new Error("Invalid product quantity.");
    }

    if (
      !Number.isFinite(product.price) ||
      product.price <= 0 ||
      Math.abs(product.price * 100 - Math.round(product.price * 100)) > 1e-6
    ) {
      throw new Error(`Invalid price for ${product.title}.`);
    }

    if (!Number.isInteger(product.stock) || product.stock < quantity) {
      throw new Error(`Insufficient stock for ${product.title}.`);
    }

    const pricePaise = Math.round(product.price * 100);
    subtotalPaise += pricePaise * quantity;

    orderItems.push({
      id,
      title: product.title,
      price: product.price,
      image: getProductImageSrc(id, product.images[0] ?? "", {
        version: product.updatedAt,
        size: "thumb",
      }),
      quantity,
    });
  }

  const totals = calculateOrderTotals(subtotalPaise, couponCode);
  const totalPaise = totals.totalPaise;

  if (!Number.isSafeInteger(totalPaise) || totalPaise <= 0) {
    throw new Error("Invalid order total.");
  }

  const reservedAt = new Date();
  const expiresAt = new Date(reservedAt.getTime() + RESERVATION_DURATION_MS);
  const userObjectId =
    userId && Types.ObjectId.isValid(userId)
      ? new Types.ObjectId(userId)
      : undefined;

  let attemptedCouponClaim = false;

  try {
    if (totals.appliedCoupon) {
      attemptedCouponClaim = true;
      await claimCouponRedemption({
        couponCode: totals.appliedCoupon,
        orderId,
        identity: {
          userId,
          accountEmail,
          shippingEmail: shippingDetails.email,
          shippingPhone: shippingDetails.phone,
        },
        expiresAt,
        session,
      });
    }

    for (const product of products) {
      const id = product._id.toString();
      const quantity = quantities.get(id)!;

      // Conditional update prevents stock from becoming negative.
      const stockUpdate = await Product.updateOne(
        {
          _id: product._id,
          stock: { $gte: quantity },
        },
        {
          $inc: { stock: -quantity },
        },
        session ? { session } : undefined
      );

      if (stockUpdate.modifiedCount !== 1) {
        throw new Error(`Insufficient stock for ${product.title}.`);
      }

      decremented.push({ id: product._id, quantity });
    }

    const order = new Order({
      _id: orderId,
      ...(userObjectId ? { userId: userObjectId } : {}),
      amount: totalPaise / 100,
      amountPaise: totalPaise,
      ...(totals.appliedCoupon
        ? {
            couponCode: totals.appliedCoupon,
            discountAmount: totals.discountPaise / 100,
          }
        : {}),
      items: orderItems,
      shippingDetails,
      status: "created",
      reservationStatus: "reserved" satisfies ReservationStatus,
      reservedAt,
      expiresAt,
    });

    await order.save(session ? { session } : undefined);

    return {
      orderId: order._id.toString(),
      amountPaise: totalPaise,
      discountPaise: totals.discountPaise,
      couponCode: totals.appliedCoupon,
      expiresAt,
      items: orderItems,
    };
  } catch (error) {
    // When running without a multi-document transaction (standalone local MongoDB),
    // compensate by releasing any coupon claim and restoring decremented stock.
    if (!session) {
      if (attemptedCouponClaim) {
        try {
          await releaseCouponRedemption(orderId, null);
        } catch (couponRollbackError) {
          console.error(
            `CRITICAL: Standalone coupon rollback failed for order ${orderId}:`,
            couponRollbackError
          );
        }
      }

      for (const entry of decremented) {
        try {
          await Product.updateOne(
            { _id: entry.id },
            { $inc: { stock: entry.quantity } }
          );
        } catch (rollbackError) {
          console.error(
            `CRITICAL: Standalone rollback failed for product ${entry.id}:`,
            rollbackError
          );
        }
      }
    }
    throw error;
  }
}

export async function reserveInventory(
  input: ReserveInventoryInput
): Promise<ReservationResult> {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error("Your cart is empty.");
  }

  if (input.items.length > 20) {
    throw new Error("Too many different products in your cart.");
  }

  // Combine duplicate product IDs.
  const quantities = new Map<string, number>();

  for (const item of input.items) {
    if (
      !item ||
      typeof item.id !== "string" ||
      !/^[a-f\d]{24}$/i.test(item.id) ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 99
    ) {
      throw new Error("Invalid cart item.");
    }

    const id = item.id.toLowerCase();
    const total = (quantities.get(id) ?? 0) + item.quantity;

    if (total > 99) {
      throw new Error("Maximum quantity per product is 99.");
    }

    quantities.set(id, total);
  }

  await connectToDatabase();

  if (!(await supportsMongoTransactions())) {
    return executeReserveInventory(
      quantities,
      input.shippingDetails,
      input.couponCode,
      input.userId,
      input.accountEmail,
      null
    );
  }

  const session = await mongoose.startSession();

  try {
    let result: ReservationResult | null = null;

    try {
      await session.withTransaction(async () => {
        result = await executeReserveInventory(
          quantities,
          input.shippingDetails,
          input.couponCode,
          input.userId,
          input.accountEmail,
          session
        );
      });
    } catch (error) {
      if (isTransactionUnsupportedError(error)) {
        result = await executeReserveInventory(
          quantities,
          input.shippingDetails,
          input.couponCode,
          input.userId,
          input.accountEmail,
          null
        );
      } else {
        throw error;
      }
    }

    if (!result) {
      throw new Error("Could not create inventory reservation.");
    }

    return result;
  } finally {
    await session.endSession();
  }
}

async function executeReleaseInventory(
  orderId: string,
  reason: "expired" | "released",
  session: ClientSession | null
): Promise<boolean> {
  const now = new Date();

  const filter: Record<string, unknown> = {
    _id: new Types.ObjectId(orderId),
    reservationStatus: "reserved",
    stockReleasedAt: { $exists: false },
  };

  if (reason === "expired") {
    filter.expiresAt = { $lte: now };
  }

  // Atomically claim the reservation before restoring stock.
  const order = await Order.findOneAndUpdate(
    filter,
    {
      $set: {
        reservationStatus: reason,
        stockReleasedAt: now,
        status: "failed",
      },
    },
    session
      ? { returnDocument: "after", session }
      : { returnDocument: "after" }
  );

  if (!order) {
    return false;
  }

  for (const item of order.items) {
    if (
      !item.id ||
      !/^[a-f\d]{24}$/i.test(item.id) ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1
    ) {
      throw new Error("Invalid product data in reserved order.");
    }

    const stockUpdate = await Product.updateOne(
      { _id: new Types.ObjectId(item.id) },
      { $inc: { stock: item.quantity } },
      session ? { session } : undefined
    );

    if (stockUpdate.matchedCount === 0) {
      // Product was deleted after reservation; skip restoring its stock so the reservation still closes cleanly.
      console.warn(
        `Skipping stock restore for deleted product ${item.id} on order ${orderId}.`
      );
      continue;
    }

    if (stockUpdate.modifiedCount !== 1) {
      throw new Error(`Could not restore stock for product ${item.id}.`);
    }
  }

  await releaseCouponRedemption(order._id, session);

  return true;
}

export async function releaseInventory(
  orderId: string,
  reason: "expired" | "released" = "expired"
): Promise<boolean> {
  if (!/^[a-f\d]{24}$/i.test(orderId)) {
    throw new Error("Invalid order ID.");
  }

  await connectToDatabase();

  if (!(await supportsMongoTransactions())) {
    return executeReleaseInventory(orderId, reason, null);
  }

  const session = await mongoose.startSession();

  try {
    let released = false;

    try {
      await session.withTransaction(async () => {
        released = await executeReleaseInventory(orderId, reason, session);
      });
    } catch (error) {
      if (isTransactionUnsupportedError(error)) {
        released = await executeReleaseInventory(orderId, reason, null);
      } else {
        throw error;
      }
    }

    return released;
  } finally {
    await session.endSession();
  }
}

/**
 * Releases a small batch of expired reservations opportunistically.
 * Safe to invoke from request paths because each release is atomic and idempotent.
 */
export async function cleanupExpiredReservations(limit = 5): Promise<number> {
  await connectToDatabase();

  const now = new Date();
  const expiredOrders = await Order.find({
    reservationStatus: "reserved",
    expiresAt: { $lte: now },
    stockReleasedAt: { $exists: false },
  })
    .select("_id")
    .sort({ expiresAt: 1 })
    .limit(limit)
    .lean();

  let releasedCount = 0;

  for (const order of expiredOrders) {
    try {
      const released = await releaseInventory(order._id.toString(), "expired");
      if (released) {
        releasedCount++;
      }
    } catch (error) {
      console.error(
        `Failed opportunistic release for order ${order._id}:`,
        error
      );
    }
  }

  return releasedCount;
}

/**
 * Releases any expired or orphaned reserved coupon claims matching a user's
 * identity keys so they are not blocked by their own timed-out checkout.
 */
export async function cleanupExpiredCouponReservations(
  couponCode: CouponCode,
  identity: CouponIdentityInput
): Promise<void> {
  await connectToDatabase();

  const { identityKeys } = buildCouponIdentity(identity);
  if (identityKeys.length === 0) return;

  const claims = await CouponRedemption.find({
    couponCode,
    identityKey: { $in: identityKeys },
    status: "reserved",
  })
    .select("orderId")
    .lean();

  if (claims.length === 0) return;

  const orderIds = [
    ...new Set(claims.map((c) => c.orderId.toString())),
  ];

  const now = new Date();
  for (const orderId of orderIds) {
    const order = await Order.findById(orderId)
      .select("status reservationStatus expiresAt stockReleasedAt")
      .lean();

    if (
      !order ||
      order.status === "failed" ||
      order.reservationStatus === "released" ||
      order.reservationStatus === "expired" ||
      order.reservationStatus === "refund_required"
    ) {
      await releaseCouponRedemption(orderId, null);
      continue;
    }

    if (
      order.reservationStatus === "reserved" &&
      order.expiresAt &&
      order.expiresAt <= now &&
      !order.stockReleasedAt
    ) {
      await releaseInventory(orderId, "expired");
    }
  }
}
