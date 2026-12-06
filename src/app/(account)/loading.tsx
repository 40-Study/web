import { PageSkeleton } from "@/components/ui/page-skeletons";

/** Loading boundary cho route group (account): khung chờ giữ bố cục trang thay vì màn trống. */
export default function AccountRouteLoading() {
  return <PageSkeleton kind="table" label="Đang tải trang" />;
}
