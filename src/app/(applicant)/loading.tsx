import { PageSkeleton } from "@/components/ui/page-skeletons";

/** Loading boundary cho route group (applicant): khung chờ giữ bố cục trang thay vì màn trống. */
export default function ApplicantRouteLoading() {
  return <PageSkeleton kind="table" label="Đang tải trang" />;
}
