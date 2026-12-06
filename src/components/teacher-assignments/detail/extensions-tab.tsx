"use client";

/** Tab "Gia hạn": yêu cầu gia hạn riêng chờ duyệt (duyệt / từ chối ngay tại dòng) và các yêu cầu đã xử lý. */

import Link from "next/link";
import { getErrorMessage } from "@/lib/error-messages";
import type { ExtensionRequest } from "@/services/assignment-manage.service";
import { ExtensionDecision } from "../assignment-actions";
import { formatShortDateTime, studentHref } from "../assignment-manage-format";
import { SectionSkeleton } from "@/components/ui/page-skeletons";

interface ExtensionsTabProps {
  assignmentId: string;
  requests: ExtensionRequest[] | undefined;
  isLoading: boolean;
  error: unknown;
}

export function ExtensionsTab({ assignmentId, requests, isLoading, error }: ExtensionsTabProps) {
  if (isLoading) return <SectionSkeleton kind="list" label="Đang tải yêu cầu gia hạn" count={3} />;
  if (error)
    return (
      <p role="alert" className="py-8 text-center text-sm text-muted-foreground">
        {getErrorMessage(error, "Không tải được yêu cầu gia hạn")}
      </p>
    );
  const all = requests ?? [];
  const pending = all.filter((r) => r.status === "pending");
  const done = all.filter((r) => r.status !== "pending");

  return (
    <div className="space-y-8">
      <section aria-labelledby="ext-pending">
        <h2 id="ext-pending" className="border-b pb-2 text-base font-semibold">
          Chờ duyệt <span className="ml-1 font-normal text-muted-foreground tabular-nums">{pending.length}</span>
        </h2>
        {pending.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">Không có yêu cầu nào đang chờ.</p>
        ) : (
          <ul className="divide-y">
            {pending.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium">
                    <Link href={studentHref(r.student_id)} className="hover:underline">
                      {r.student_name || "Học viên"}
                    </Link>
                    <span className="font-normal text-muted-foreground">
                      {" "}
                      · xin đến {formatShortDateTime(r.requested_until)} (+{r.requested_days} ngày)
                    </span>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {r.reason ? `“${r.reason}”` : "Không ghi lý do"} · gửi {formatShortDateTime(r.created_at)}
                  </p>
                </div>
                <ExtensionDecision requestId={r.id} assignmentId={assignmentId} studentName={r.student_name || "học viên"} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="ext-done">
        <h2 id="ext-done" className="border-b pb-2 text-base font-semibold">
          Đã xử lý <span className="ml-1 font-normal text-muted-foreground tabular-nums">{done.length}</span>
        </h2>
        {done.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">Chưa có yêu cầu nào được xử lý.</p>
        ) : (
          <ul className="divide-y">
            {done.map((r) => (
              <li key={r.id} className="py-3">
                <p className="font-medium">
                  <Link href={studentHref(r.student_id)} className="hover:underline">
                    {r.student_name || "Học viên"}
                  </Link>
                </p>
                <p className="text-sm text-muted-foreground">
                  {r.status === "approved"
                    ? `Đã duyệt đến ${formatShortDateTime(r.approved_until ?? r.requested_until)}`
                    : `Từ chối (xin đến ${formatShortDateTime(r.requested_until)})`}
                  {r.reviewed_at ? ` · ${formatShortDateTime(r.reviewed_at)}` : ""}
                  {r.review_note ? ` · “${r.review_note}”` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
