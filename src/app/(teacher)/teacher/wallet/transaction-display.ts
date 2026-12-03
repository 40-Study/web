import { formatWithdrawalAmount } from "@/lib/withdrawal-format";
import { formatVnDateThenTime } from "@/lib/vn-datetime";
import { matchesSearchQuery } from "@/lib/text-search";
import type { TeacherEntryDirection, TeacherTransaction } from "@/services/wallet.service";

type BadgeVariant = "success" | "warning" | "secondary" | "destructive";

const STATUS_CONFIG: Record<string, { label: string; variant: BadgeVariant }> = {
  completed: { label: "Hoàn thành", variant: "success" },
  pending: { label: "Chờ xử lý", variant: "warning" },
  cancelled: { label: "Đã huỷ", variant: "secondary" },
  failed: { label: "Thất bại", variant: "destructive" },
  refunded: { label: "Đã hoàn tiền", variant: "destructive" },
};

export function getStatusConfig(status: string): { label: string; variant: BadgeVariant } {
  return STATUS_CONFIG[status] ?? { label: status, variant: "secondary" as BadgeVariant };
}

// QA-B-14: trang ví từng trộn "22/9/2026" (giao dịch) với "29/09/2026 23:23" (rút tiền) và "438.200 ₫" với
// "250.000đ". Cả trang dùng chung một định dạng: ngày giờ VN "dd/MM/yyyy HH:mm", tiền "438.200đ" như khối rút tiền.
export const formatDate = formatVnDateThenTime;
export const formatMoney = formatWithdrawalAmount;

/** Hướng của bút toán; backend cũ không có `direction` thì suy từ `type`/`status` như trước. */
export function entryDirection(tx: Pick<TeacherTransaction, "direction" | "type" | "status">): TeacherEntryDirection {
  if (tx.direction) return tx.direction;
  if (tx.type === "expense") return "out";
  return tx.status === "completed" ? "in" : "none";
}

/** Key React duy nhất: `id` của bút toán, hoặc ghép đơn + khoá + loại với backend cũ. */
export function entryKey(tx: TeacherTransaction): string {
  return tx.id ?? `${tx.order_id}-${tx.course_id}-${tx.type}`;
}

/** Số thực nhận; backend cũ chưa tách phí thì là giá bán. */
export function entryNetAmount(tx: TeacherTransaction): number {
  return Number(tx.net_amount ?? tx.amount);
}

/** Số thực nhận có dấu (cộng ra tổng thu nhập). */
export function entryBalanceEffect(tx: TeacherTransaction): number {
  if (tx.balance_effect !== undefined) return Number(tx.balance_effect);
  const dir = entryDirection(tx);
  return dir === "in" ? entryNetAmount(tx) : dir === "out" ? -entryNetAmount(tx) : 0;
}

/** Lúc bút toán xảy ra; backend cũ chỉ có ngày tạo đơn. */
export function entryDate(tx: TeacherTransaction): string {
  return tx.occurred_at ?? tx.created_at;
}

/**
 * Dấu và màu của số tiền một bút toán theo hướng: "in" (+, xanh) là tiền đã vào ví, "out" (−, đỏ) là hoàn tiền trừ
 * lại, "none" trung tính (đơn chưa thanh toán). P2 QA 260927 teacher: đơn đã huỷ không được hiện "+" xanh.
 */
export function transactionAmountDisplay(tx: Pick<TeacherTransaction, "direction" | "type" | "status">): {
  sign: string;
  className: string;
} {
  const dir = entryDirection(tx);
  if (dir === "out") return { sign: "-", className: "text-red-500" };
  if (dir === "in") return { sign: "+", className: "text-green-700 dark:text-green-400" };
  return { sign: "", className: "text-muted-foreground" };
}

/**
 * Các dòng bảng đang hiện, lọc theo ô tìm kiếm (không dấu, hoa thường). File CSV dùng đúng hàm này (Q8-T03) nên luôn
 * khớp bảng. Backend mới chỉ trả bút toán của đơn đã thanh toán; đơn đã huỷ (backend cũ còn trả) vẫn bị ẩn.
 */
export function visibleWalletTransactions(transactions: TeacherTransaction[], searchQuery: string): TeacherTransaction[] {
  return transactions.filter(
    (tx) => tx.status !== "cancelled" && matchesSearchQuery(searchQuery, tx.order_number, tx.course_name, tx.buyer_name),
  );
}
