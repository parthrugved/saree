export const GST_RATE = 0.05;
const MIN_PAYABLE_PAISE = 100; // Razorpay INR minimum is ₹1 (100 paise)

export type CouponCode = "WELCOME100" | "COMBO300" | "REFER150";

export interface CouponDefinition {
  code: CouponCode;
  discountRupees: number;
}

export const COUPONS: Record<CouponCode, CouponDefinition> = {
  WELCOME100: { code: "WELCOME100", discountRupees: 100 },
  COMBO300: { code: "COMBO300", discountRupees: 300 },
  REFER150: { code: "REFER150", discountRupees: 150 },
};

export function normalizeCouponCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function getCouponByCode(raw?: string | null): CouponDefinition | null {
  if (!raw || typeof raw !== "string") return null;
  const normalized = normalizeCouponCode(raw);
  if (Object.prototype.hasOwnProperty.call(COUPONS, normalized)) {
    return COUPONS[normalized as CouponCode];
  }
  return null;
}

export interface OrderTotals {
  subtotalPaise: number;
  gstPaise: number;
  grossTotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  appliedCoupon: CouponCode | null;
}

export function calculateOrderTotals(
  subtotalPaise: number,
  couponCode?: string | null
): OrderTotals {
  const safeSubtotalPaise =
    Number.isFinite(subtotalPaise) && subtotalPaise > 0
      ? Math.round(subtotalPaise)
      : 0;
  const gstPaise = Math.round(safeSubtotalPaise * GST_RATE);
  const grossTotalPaise = safeSubtotalPaise + gstPaise;

  const coupon = getCouponByCode(couponCode);
  const rawDiscountPaise = coupon ? coupon.discountRupees * 100 : 0;
  const maxDiscountPaise = Math.max(0, grossTotalPaise - MIN_PAYABLE_PAISE);
  const discountPaise =
    safeSubtotalPaise > 0 && coupon
      ? Math.min(rawDiscountPaise, maxDiscountPaise)
      : 0;
  const totalPaise = grossTotalPaise - discountPaise;

  return {
    subtotalPaise: safeSubtotalPaise,
    gstPaise,
    grossTotalPaise,
    discountPaise,
    totalPaise,
    appliedCoupon: coupon ? coupon.code : null,
  };
}
