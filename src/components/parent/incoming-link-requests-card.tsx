"use client";

import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useIncomingLinkRequests, useRespondLinkRequest } from "@/hooks/queries/use-parent-link";
import { RELATIONSHIP_OPTIONS } from "./link-child-form";
import { FamilyLoadError } from "./family-load-error";

const relationshipLabel = (value: string) =>
  RELATIONSHIP_OPTIONS.find((o) => o.value === value)?.label ?? value;

/** "2011-05-20" -> "20/05/2011". Ngày lịch, không qua Date để khỏi lệch múi giờ. */
export function formatBirthDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

/**
 * Học sinh xem yêu cầu liên kết do phụ huynh gửi và tự quyết định (Q4). Chỉ khi bấm "Xác nhận"
 * phụ huynh mới xem được tiến độ; không hiện gì khi không có yêu cầu đang chờ.
 */
export function IncomingLinkRequestsCard({ className }: { className?: string }) {
  const { data: requests = [], isError, refetch } = useIncomingLinkRequests();
  const respond = useRespondLinkRequest();

  if (isError) {
    return <FamilyLoadError className={className} what="yêu cầu liên kết từ phụ huynh" onRetry={() => refetch()} />;
  }
  if (requests.length === 0) return null;

  return (
    <div className={className}>
      <div className="bg-card rounded-2xl border border-amber-200 p-5 dark:border-amber-500/30">
        <div className="flex items-center gap-2 mb-1">
          <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          <h2 className="text-base font-semibold text-foreground">Yêu cầu liên kết từ phụ huynh</h2>
        </div>
        <p className="text-sm text-muted-foreground mb-2">
          Khi bạn xác nhận, người này xem được tiến độ học tập, điểm số và điểm danh của bạn. Chỉ xác nhận nếu đúng là phụ huynh của bạn.
        </p>
        <p className="text-sm text-muted-foreground mb-4" data-testid="link-permissions-default-note">
          Cả ba quyền xem đều được bật sẵn khi liên kết, kể cả khi trước đây bạn từng tắt quyền của người này. Nếu bạn
          từ 18 tuổi trở lên, sau khi xác nhận bạn có thể tắt từng quyền ở mục &ldquo;Phụ huynh đang liên kết&rdquo;.
          Nếu bạn dưới 18 tuổi, phụ huynh quản lý liên kết: bạn không tắt được quyền xem và không tự huỷ được liên kết.
        </p>
        <ul className="space-y-3">
          {requests.map((r) => {
            const name = r.parent ? r.parent.full_name || r.parent.username : "Phụ huynh";
            return (
              <li key={r.id} className="rounded-xl border border-border p-4">
                <p className="text-sm text-foreground">
                  <span className="font-medium">{name}</span>{" "}
                  <span className="text-muted-foreground">({r.parent?.email})</span> muốn liên kết với bạn với vai trò{" "}
                  <span className="font-medium">{relationshipLabel(r.relationship)}</span>.
                </p>
                {r.student_date_of_birth && (
                  <p className="mt-2 text-sm text-foreground" data-testid="link-request-dob">
                    Ngày sinh của bạn theo phụ huynh khai:{" "}
                    <span className="font-medium">{formatBirthDate(r.student_date_of_birth)}</span>. Khi xác nhận, ngày
                    sinh này thay cho ngày sinh trong hồ sơ của bạn. Nếu sai, hãy từ chối và nhờ phụ huynh gửi lại.
                  </p>
                )}
                {r.message && <p className="mt-2 text-sm italic text-muted-foreground">&ldquo;{r.message}&rdquo;</p>}
                <div className="mt-3 flex gap-2">
                  <Button
                    size="sm"
                    disabled={respond.isPending}
                    onClick={() => respond.mutate({ requestId: r.id, action: "accept" })}
                  >
                    Xác nhận
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={respond.isPending}
                    onClick={() => respond.mutate({ requestId: r.id, action: "reject" })}
                  >
                    Từ chối
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
