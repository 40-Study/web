import { Calendar, CheckCircle2, ClipboardList } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

interface Props {
  courseTitle?: string;
  className?: string;
  sessionLabel?: string;
  stats: { total: number; published: number; draft: number };
}

/** Khoá / Lớp / Buổi đang chọn, hiện rõ trước khi tạo hoặc công bố để không giao nhầm lớp. */
export function AssignmentTargetSummaryCard({ courseTitle, className, sessionLabel, stats }: Props) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="grid gap-3 md:grid-cols-3">
          <TargetBox label="Khoá học đang chọn" value={courseTitle} />
          <TargetBox label="Lớp đang chọn" value={className} />
          <TargetBox label="Buổi học đang chọn" value={sessionLabel} />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <SummaryBox icon={<ClipboardList className="h-4 w-4" />} label="Tổng bài" value={stats.total} />
          <SummaryBox icon={<CheckCircle2 className="h-4 w-4" />} label="Đã công bố" value={stats.published} />
          <SummaryBox icon={<Calendar className="h-4 w-4" />} label="Bản nháp" value={stats.draft} />
        </div>
      </CardContent>
    </Card>
  );
}

function TargetBox({ label, value }: { label: string; value?: string }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-medium">{value ?? "Chưa chọn"}</p>
    </div>
  );
}

function SummaryBox({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="rounded-lg border p-3">
      <div className="inline-flex items-center gap-2 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      <p className="mt-1 text-xl font-bold">{value}</p>
    </div>
  );
}
