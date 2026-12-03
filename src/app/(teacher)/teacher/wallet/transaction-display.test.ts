import { describe, expect, it } from "vitest";
import type { TeacherTransaction } from "@/services/wallet.service";
import { transactionAmountDisplay, visibleWalletTransactions } from "./transaction-display";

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
    expect(transactionAmountDisplay({ direction: "in" }).sign).toBe("+");
    expect(transactionAmountDisplay({ direction: "out" })).toEqual({ sign: "-", className: "text-red-500" });
    expect(transactionAmountDisplay({ direction: "none" })).toEqual({ sign: "", className: "text-muted-foreground" });
  });
});
