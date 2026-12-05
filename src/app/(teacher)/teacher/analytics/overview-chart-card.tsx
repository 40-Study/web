import type { LucideIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

/** Thẻ biểu đồ: tiêu đề + mô tả + biểu đồ, hoặc trạng thái rỗng khi `isEmpty`. */
export function OverviewChartCard({
  title,
  description,
  icon,
  isEmpty,
  emptyTitle,
  emptyDescription,
  className,
  children,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  isEmpty: boolean;
  emptyTitle: string;
  emptyDescription: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className={className} aria-label={title} role="group">
      <CardHeader className="p-5 pb-2">
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="p-5 pt-2">
        {isEmpty ? <EmptyState icon={icon} title={emptyTitle} description={emptyDescription} className="py-8" /> : children}
      </CardContent>
    </Card>
  );
}
