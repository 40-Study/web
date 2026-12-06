import { AuthCard } from "@/components/auth/auth-card";

/**
 * Thẻ "đang xử lý" cho các trang auth chưa có gì để hiện (đang kiểm tra phiên, đang chuyển hướng,
 * đang chờ cờ của bước trước): thay cho `return null` để người dùng không thấy màn trơn.
 */
export function AuthPendingCard({ text = "Đang tải..." }: { text?: string }) {
  return (
    <AuthCard>
      <div role="status" aria-live="polite" className="flex flex-col items-center gap-4 py-8">
        <div
          className="h-8 w-8 animate-spin rounded-full border-4 border-primary/25 border-t-primary"
          aria-hidden="true"
        />
        <p className="text-sm text-muted-foreground">{text}</p>
      </div>
    </AuthCard>
  );
}
