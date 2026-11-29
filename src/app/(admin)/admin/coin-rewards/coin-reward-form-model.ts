import type { CreateCoinRewardInput, UpdateCoinRewardInput } from "@/services/admin-coin-reward.service";
import type { AdminCoinRewardRow } from "@/hooks/queries/use-admin-coin-rewards";

/** Giá trị form (chuỗi như ô nhập). `stock` rỗng = không giới hạn kho. */
export interface CoinRewardFormValues {
  voucher_id: string;
  title: string;
  description: string;
  coin_cost: string;
  stock: string;
  is_active: boolean;
}

/** Trần giá khớp validate backend (`coin_cost` gt=0, lte=100000000). */
export const MAX_COIN_COST = 100_000_000;

export function emptyCoinRewardForm(): CoinRewardFormValues {
  return { voucher_id: "", title: "", description: "", coin_cost: "", stock: "", is_active: true };
}

export function formFromReward(r: AdminCoinRewardRow): CoinRewardFormValues {
  return {
    voucher_id: r.voucher_id,
    title: r.title,
    description: r.description ?? "",
    coin_cost: String(r.coin_cost),
    stock: r.stock === null ? "" : String(r.stock),
    is_active: r.is_active ?? true,
  };
}

/** Lỗi validate phía web (cùng luật backend) hoặc null khi hợp lệ. */
export function validateCoinRewardForm(v: CoinRewardFormValues, creating: boolean): string | null {
  if (creating && !v.voucher_id) return "Chọn voucher sẽ cấp khi đổi.";
  if (!v.title.trim()) return "Nhập tên phần thưởng.";
  if (v.title.trim().length > 255) return "Tên phần thưởng tối đa 255 ký tự.";
  if (v.description.length > 2000) return "Mô tả tối đa 2000 ký tự.";
  const cost = Number(v.coin_cost);
  if (!Number.isSafeInteger(cost) || cost <= 0 || cost > MAX_COIN_COST) return "Giá xu phải là số nguyên từ 1 tới 100.000.000.";
  if (v.stock.trim() !== "") {
    const stock = Number(v.stock);
    if (!Number.isSafeInteger(stock) || stock < 0) return "Số lượng kho phải là số nguyên từ 0 (bỏ trống = không giới hạn).";
  }
  return null;
}

export function toCreateInput(v: CoinRewardFormValues): CreateCoinRewardInput {
  const stock = v.stock.trim() === "" ? null : Number(v.stock);
  return {
    voucher_id: v.voucher_id,
    title: v.title.trim(),
    description: v.description.trim() || undefined,
    coin_cost: Number(v.coin_cost),
    stock,
  };
}

/**
 * PATCH chỉ gửi trường đã đổi. Kho: đang giới hạn mà xoá trống ô -> `clear_stock: true` (gửi `stock: null` backend
 * không phân biệt được với "không gửi").
 */
export function toUpdateInput(v: CoinRewardFormValues, original: AdminCoinRewardRow): UpdateCoinRewardInput {
  const out: UpdateCoinRewardInput = {};
  if (v.title.trim() !== original.title) out.title = v.title.trim();
  if (v.description.trim() !== (original.description ?? "")) out.description = v.description.trim();
  if (Number(v.coin_cost) !== original.coin_cost) out.coin_cost = Number(v.coin_cost);
  const stock = v.stock.trim() === "" ? null : Number(v.stock);
  if (stock === null && original.stock !== null) out.clear_stock = true;
  else if (stock !== null && stock !== original.stock) out.stock = stock;
  // Trạng thái không rõ (null) thì form mở với "bật"; chỉ gửi khi admin thực sự đổi công tắc, không ép bật ngầm.
  if (v.is_active !== (original.is_active ?? true)) out.is_active = v.is_active;
  return out;
}
