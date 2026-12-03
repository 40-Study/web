import { describe, expect, it } from "vitest";
import type { TeacherTransaction } from "@/services/wallet.service";
import {
  entryBalanceEffect,
  entryKey,
  entryNetAmount,
  transactionAmountDisplay,
  visibleWalletTransactions,
} from "./transaction-display";

const tx = (o: Partial<TeacherTransaction>): TeacherTransaction => ({
  id: "sale:i", entry_type: "sale", direction: "in", order_item_id: "i", platform_fee: 0, net_amount: 1, balance_effect: 1,
  occurred_at: "2026-09-01T00:00:00Z", order_id: "o", order_number: "DH1", course_name: "Khoá", course_id: "c",
  buyer_name: "Lê Văn C", amount: 1, currency: "VND", type: "income", status: "completed", created_at: "2026-09-01T00:00:00Z", ...o,
});

describe("visibleWalletTransactions (Q8-T01 + T03)", () => {
  const rows = [tx({ order_number: "A" }), tx({ order_number: "C", buyer_name: "student1" })];

  it("tìm tên người mua không dấu ('Le' ra 'Lê')", () => {
    expect(visibleWalletTransactions(rows, "").map((t) => t.order_number)).toEqual(["A", "C"]);
    expect(visibleWalletTransactions(rows, "le van").map((t) => t.order_number)).toEqual(["A"]);
  });
});

describe("transactionAmountDisplay", () => {
  it("dấu và màu theo direction", () => {
    expect(transactionAmountDisplay({ direction: "in", type: "income", status: "refunded" }).sign).toBe("+");
    expect(transactionAmountDisplay({ direction: "out", type: "expense", status: "refunded" })).toEqual({ sign: "-", className: "text-red-500" });
    expect(transactionAmountDisplay({ direction: "none", type: "income", status: "completed" })).toEqual({ sign: "", className: "text-muted-foreground" });
  });
});

describe("backend cũ (chưa có trường bút toán)", () => {
  const old = (o: Partial<TeacherTransaction>): TeacherTransaction => ({
    order_id: "o", order_number: "DH1", course_name: "Khoá", course_id: "c", buyer_name: "B", amount: 200000,
    currency: "VND", type: "income", status: "completed", created_at: "2026-09-01T00:00:00Z", ...o,
  });

  it("key không trùng giữa dòng thu nhập và hoàn tiền, số tiền không NaN, dấu theo type/status", () => {
    const sale = old({});
    const refund = old({ type: "expense", status: "refunded" });
    expect(entryKey(sale)).not.toBe(entryKey(refund));
    expect(entryNetAmount(sale)).toBe(200000);
    expect(entryBalanceEffect(sale)).toBe(200000);
    expect(entryBalanceEffect(refund)).toBe(-200000);
    expect(entryBalanceEffect(old({ status: "pending" }))).toBe(0);
    expect(transactionAmountDisplay(refund).sign).toBe("-");
    expect(transactionAmountDisplay(old({ status: "cancelled" })).sign).toBe("");
  });

  it("vẫn ẩn đơn đã huỷ mà backend cũ còn trả", () => {
    expect(visibleWalletTransactions([old({ order_number: "A" }), old({ order_number: "H", status: "cancelled" })], "").map((t) => t.order_number)).toEqual(["A"]);
  });
});
