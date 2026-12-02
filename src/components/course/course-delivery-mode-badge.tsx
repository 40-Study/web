import { Badge } from "@/components/ui/badge";
import { DELIVERY_MODE_LABELS, normalizeDeliveryMode } from "@/lib/course-delivery-mode";

/** Nhãn hình thức học ("Tự học" / "Học theo lớp"). Thiếu hoặc lạ -> "Tự học" (backend cũ chưa có trường). */
export function CourseDeliveryModeBadge({
  mode,
  className,
  size,
}: {
  mode?: string | null;
  className?: string;
  size?: "default" | "sm" | "lg";
}) {
  const normalized = normalizeDeliveryMode(mode);
  return (
    <Badge
      variant={normalized === "cohort" ? "default" : "outline"}
      data-testid="course-delivery-mode-badge"
      data-mode={normalized}
      size={size}
      className={className}
    >
      {DELIVERY_MODE_LABELS[normalized]}
    </Badge>
  );
}
