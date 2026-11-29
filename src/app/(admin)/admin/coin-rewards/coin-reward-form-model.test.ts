import { describe, expect, it } from "vitest";
import type { AdminCoinRewardRow } from "@/hooks/queries/use-admin-coin-rewards";
import { formFromReward, toCreateInput, toUpdateInput, validateCoinRewardForm, emptyCoinRewardForm } from "./coin-reward-form-model";

const row = (over: Partial<AdminCoinRewardRow> = {}): AdminCoinRewardRow => ({
  id: "rw1",
  voucher_id: "v1",
  title: "Giảm 20%",
  description: "",
  coin_cost: 200,
  stock: 5,
  is_active: true,
  ...over,
});

describe("coin reward form model", () => {
  it("validate theo luật backend: voucher khi tạo, tên, giá 1..100.000.000, kho >= 0", () => {
    const base = { ...emptyCoinRewardForm(), voucher_id: "v1", title: "A", coin_cost: "10" };
    expect(validateCoinRewardForm(base, true)).toBeNull();
    expect(validateCoinRewardForm({ ...base, voucher_id: "" }, true)).toContain("voucher");
    expect(validateCoinRewardForm({ ...base, voucher_id: "" }, false)).toBeNull();
    expect(validateCoinRewardForm({ ...base, title: "  " }, true)).toContain("tên");
    expect(validateCoinRewardForm({ ...base, coin_cost: "0" }, true)).toContain("Giá");
    expect(validateCoinRewardForm({ ...base, coin_cost: "100000001" }, true)).toContain("Giá");
    expect(validateCoinRewardForm({ ...base, coin_cost: "1.5" }, true)).toContain("Giá");
    expect(validateCoinRewardForm({ ...base, stock: "-1" }, true)).toContain("kho");
  });

  it("tạo: kho trống = null (không giới hạn), mô tả trống bỏ đi", () => {
    expect(toCreateInput({ ...emptyCoinRewardForm(), voucher_id: "v1", title: " Áo ", coin_cost: "900" })).toEqual({
      voucher_id: "v1",
      title: "Áo",
      description: undefined,
      coin_cost: 900,
      stock: null,
    });
  });

  it("sửa: chỉ gửi trường đổi; xoá trống kho đang giới hạn -> clear_stock", () => {
    const original = row();
    expect(toUpdateInput(formFromReward(original), original)).toEqual({});
    expect(toUpdateInput({ ...formFromReward(original), coin_cost: "250", stock: "" }, original)).toEqual({
      coin_cost: 250,
      clear_stock: true,
    });
    expect(toUpdateInput({ ...formFromReward(original), is_active: false }, original)).toEqual({ is_active: false });
  });

  it("trạng thái không rõ (null): không ép bật ngầm khi chỉ sửa tên", () => {
    const original = row({ is_active: null });
    expect(toUpdateInput({ ...formFromReward(original), title: "Mới" }, original)).toEqual({ title: "Mới" });
    expect(toUpdateInput({ ...formFromReward(original), is_active: false }, original)).toEqual({ is_active: false });
  });
});
