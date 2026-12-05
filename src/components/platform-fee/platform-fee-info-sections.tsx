import { BadgeCheck, CreditCard, FileText, QrCode } from "lucide-react";
import { QueryState } from "@/components/common/query-state";
import { Card } from "@/components/ui/card";
import { useMyPlatformFeeTiers } from "@/hooks/queries/use-platform-fee";
import { formatCurrency } from "@/lib/utils";
import { PLATFORM_FEE_PERIOD_LABELS, toMoney } from "@/services/platform-fee.service";

/** Các mức phí đang mở (chỉ xem): giúp đối tác biết sẽ đóng bao nhiêu trước khi quản trị viên gán mức. */
export function AvailableTiersSection() {
  const query = useMyPlatformFeeTiers();
  const tiers = query.data ?? [];
  return (
    <section className="space-y-3" aria-label="Các mức phí">
      <h2 className="text-base font-semibold text-foreground">Các mức phí</h2>
      <QueryState
        isLoading={query.isLoading}
        isError={query.isError}
        error={query.error}
        hasData={query.data !== undefined}
        onRetry={() => query.refetch()}
        isEmpty={tiers.length === 0}
        emptyTitle="Chưa có mức phí nào được mở"
        emptyDescription="Quản trị viên chưa tạo mức phí cho tài khoản này. Bạn không phải đóng phí và không bị giới hạn gì."
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {tiers.map((tier) => (
            <Card key={tier.id} className="p-4">
              <p className="font-semibold">{tier.name}</p>
              {tier.scale && <p className="text-sm text-muted-foreground">Quy mô: {tier.scale}</p>}
              {tier.description && <p className="mt-1 text-sm text-muted-foreground">{tier.description}</p>}
              <ul className="mt-3 space-y-1.5 text-sm">
                {tier.options.map((opt) => (
                  <li key={opt.period} className="flex items-baseline justify-between gap-2">
                    <span className="text-muted-foreground">{PLATFORM_FEE_PERIOD_LABELS[opt.period]}</span>
                    <span className="font-medium">
                      {formatCurrency(toMoney(opt.amount))}
                      {toMoney(opt.saving) > 0 && (
                        <span className="ml-2 text-xs font-normal text-green-700 dark:text-green-400">
                          tiết kiệm {formatCurrency(toMoney(opt.saving))}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      </QueryState>
    </section>
  );
}

const STEPS = [
  { icon: BadgeCheck, title: "Quản trị viên gán mức phí", body: "Bạn nhận thông báo và có ít nhất 30 ngày trước khi hạn đầu tiên đến." },
  { icon: CreditCard, title: "Chọn kỳ thanh toán", body: "1 tháng, 3 tháng hoặc 12 tháng; kỳ dài rẻ hơn." },
  { icon: FileText, title: "Hoá đơn được tạo", body: "Mỗi hoá đơn có mã thanh toán riêng và hạn thanh toán." },
  { icon: QrCode, title: "Chuyển khoản qua mã QR", body: "Hệ thống tự ghi nhận khi tiền vào và cộng thời gian ngay, không cần gửi biên lai." },
] as const;

/** Quy trình đóng phí sàn từ lúc được gán tới khi gia hạn xong. */
export function HowItWorksSection() {
  return (
    <section className="space-y-3" aria-label="Cách đóng phí sàn">
      <h2 className="text-base font-semibold text-foreground">Cách đóng phí</h2>
      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {STEPS.map(({ icon: Icon, title, body }, i) => (
          <li key={title}>
            <Card className="h-full p-4">
              <div className="mb-2 flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">{i + 1}</span>
                <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              </div>
              <p className="text-sm font-medium">{title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{body}</p>
            </Card>
          </li>
        ))}
      </ol>
    </section>
  );
}
