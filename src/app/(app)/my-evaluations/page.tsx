"use client";

/**
 * Nhận xét sau buổi học của học viên (GET /me/session-evaluations). Đích của thông báo "session_evaluated":
 * /my-evaluations?evaluation=<id> mở thẳng chi tiết nhận xét đó.
 */

import { PageHeader } from "@/components/common/page-header";
import { SessionEvaluationPanel } from "@/components/evaluations/session-evaluation-panel";

export default function MyEvaluationsPage() {
  return (
    <div className="page-shell page-shell-narrow">
      <PageHeader
        title="Nhận xét buổi học"
        description="Nhận xét hiệu suất sau mỗi buổi học trực tuyến và bài học video của bạn."
        backHref="/my-grades"
        backLabel="Điểm của tôi"
      />
      <SessionEvaluationPanel scope={{ kind: "student" }} emptyText="Bạn chưa có nhận xét nào. Nhận xét sẽ hiện ở đây sau khi buổi học kết thúc." />
    </div>
  );
}
