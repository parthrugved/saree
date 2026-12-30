import { ClientSession, Types } from "mongoose";
import CouponRedemption from "@/models/CouponRedemption";
import Order from "@/models/Order";
import type { CouponCode } from "@/lib/coupons";

export interface CouponIdentityInput {
  userId?: string;
  accountEmail?: string | null;
  shippingEmail?: string | null;
  shippingPhone?: string | null;
}

export class CouponAlreadyUsedError extends Error {
  readonly statusCode = 409;
  readonly couponCode: CouponCode;
  readonly reason: "paid" | "reserved" | "conflict";

  constructor(
    couponCode: CouponCode,
    reason: "paid" | "reserved" | "conflict"
  ) {
    const message =
      reason === "paid"
        ? `You have already used coupon ${couponCode}. Each coupon can only be used once per user.`
        : reason === "reserved"
          ? `Coupon ${couponCode} is currently reserved in an active checkout. Complete or cancel that checkout first.`
          : `Coupon ${couponCode} has already been used or reserved in an active checkout.`;
    super(message);
    this.name = "CouponAlreadyUsedError";
    this.couponCode = couponCode;
    this.reason = reason;
  }
}

export function isDuplicateKeyError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: unknown; writeErrors?: unknown[] };
  if (err.code === 11000) return true;
  if (Array.isArray(err.writeErrors)) {
    return err.writeErrors.some(
      (entry) =>
        typeof entry === "object" &&
        entry !== null &&
        "code" in entry &&
        (entry as { code?: unknown }).code === 11000
    );
  }
  return false;
}

function normalizeEmail(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const normalized = raw.trim().toLowerCase();
  return normalized.length > 0 ? normalized : null;
}

function normalizePhone(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

export function buildCouponIdentity(input: CouponIdentityInput): {
  userObjectId: Types.ObjectId | null;
  emails: string[];
  phones: string[];
  identityKeys: string[];
} {
  const identityKeySet = new Set<string>();
  const emailSet = new Set<string>();
  const phoneSet = new Set<string>();

  let userObjectId: Types.ObjectId | null = null;
  if (input.userId && Types.ObjectId.isValid(input.userId)) {
    userObjectId = new Types.ObjectId(input.userId);
    identityKeySet.add(`user:${userObjectId.toString()}`);
  }

  for (const rawEmail of [input.accountEmail, input.shippingEmail]) {
    const email = normalizeEmail(rawEmail);
    if (email) {
      emailSet.add(email);
      identityKeySet.add(`email:${email}`);
    }
  }

  const phone = normalizePhone(input.shippingPhone);
  if (phone) {
    phoneSet.add(phone);
    identityKeySet.add(`phone:${phone}`);
  }

  return {
    userObjectId,
    emails: [...emailSet],
    phones: [...phoneSet],
    identityKeys: [...identityKeySet],
  };
}

export async function assertCouponNotUsed(
  couponCode: CouponCode,
  identity: CouponIdentityInput,
  session: ClientSession | null = null
): Promise<void> {
  const { userObjectId, emails, phones, identityKeys } =
    buildCouponIdentity(identity);

  if (identityKeys.length === 0) {
    throw new Error("User identity is required to apply a coupon.");
  }

  const redemptionQuery = CouponRedemption.find({
    couponCode,
    identityKey: { $in: identityKeys },
  })
    .select("status")
    .lean();

  const existingRedemptions = session
    ? await redemptionQuery.session(session)
    : await redemptionQuery;

  if (existingRedemptions.some((doc) => doc.status === "paid")) {
    throw new CouponAlreadyUsedError(couponCode, "paid");
  }

  if (existingRedemptions.length > 0) {
    throw new CouponAlreadyUsedError(couponCode, "reserved");
  }

  // Also check historical Orders created before CouponRedemption tracking existed.
  const orderIdentityClauses: Record<string, unknown>[] = [];
  if (userObjectId) {
    orderIdentityClauses.push({ userId: userObjectId });
  }
  if (emails.length > 0) {
    orderIdentityClauses.push({ "shippingDetails.email": { $in: emails } });
  }
  if (phones.length > 0) {
    orderIdentityClauses.push({ "shippingDetails.phone": { $in: phones } });
  }

  if (orderIdentityClauses.length === 0) {
    return;
  }

  const now = new Date();
  const orderQuery = Order.findOne({
    couponCode,
    $and: [
      { $or: orderIdentityClauses },
      {
        $or: [
          { status: { $in: ["paid", "delivered"] } },
          {
            status: "created",
            reservationStatus: "reserved",
            expiresAt: { $gt: now },
            stockReleasedAt: { $exists: false },
          },
        ],
      },
    ],
  })
    .select("status")
    .lean();

  const existingOrder = session
    ? await orderQuery.session(session)
    : await orderQuery;

  if (existingOrder) {
    throw new CouponAlreadyUsedError(
      couponCode,
      existingOrder.status === "created" ? "reserved" : "paid"
    );
  }
}

export async function claimCouponRedemption(params: {
  couponCode: CouponCode;
  orderId: Types.ObjectId;
  identity: CouponIdentityInput;
  expiresAt: Date;
  session: ClientSession | null;
}): Promise<void> {
  const { couponCode, orderId, identity, expiresAt, session } = params;
  const { userObjectId, identityKeys } = buildCouponIdentity(identity);

  await assertCouponNotUsed(couponCode, identity, session);

  const docs = identityKeys.map((identityKey) => ({
    couponCode,
    identityKey,
    orderId,
    ...(userObjectId ? { userId: userObjectId } : {}),
    status: "reserved" as const,
    expiresAt,
  }));

  try {
    await CouponRedemption.insertMany(
      docs,
      session ? { session, ordered: true } : { ordered: true }
    );
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new CouponAlreadyUsedError(couponCode, "conflict");
    }
    throw error;
  }
}

export async function confirmCouponRedemption(
  orderId: Types.ObjectId | string,
  session: ClientSession | null = null
): Promise<void> {
  const oid =
    typeof orderId === "string" ? new Types.ObjectId(orderId) : orderId;

  await CouponRedemption.updateMany(
    { orderId: oid },
    { $set: { status: "paid" } },
    session ? { session } : undefined
  );
}

export async function releaseCouponRedemption(
  orderId: Types.ObjectId | string,
  session: ClientSession | null = null
): Promise<void> {
  const oid =
    typeof orderId === "string" ? new Types.ObjectId(orderId) : orderId;

  await CouponRedemption.deleteMany(
    { orderId: oid, status: "reserved" },
    session ? { session } : undefined
  );
}
