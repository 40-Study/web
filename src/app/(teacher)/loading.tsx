import { PageSkeleton } from "@/components/ui/page-skeletons";

/** Loading boundary cho route group (teacher): khung chờ giữ bố cục trang thay vì màn trống. */
export default function TeacherRouteLoading() {
  return <PageSkeleton kind="list" label="Đang tải trang" />;
}
