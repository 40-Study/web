/**
 * Danh sách buổi live tải theo trang ("Tải thêm"). Trước đây trang /livestream chỉ lấy trang đầu 50 buổi, buổi cũ hơn
 * không có lối vào. Backend phân trang bằng page/page_size (tối đa 100), trả `total`; dùng chung cho danh sách của
 * người gọi (GET /livestream) và danh sách buổi của con (phụ huynh).
 */
import { useInfiniteQuery } from "@tanstack/react-query";
import type { LiveSession } from "@/services/live-session.service";

export interface LiveSessionPage<T extends Pick<LiveSession, "id"> = LiveSession> {
  sessions: T[];
  total: number;
}

export function usePagedLiveSessions<T extends Pick<LiveSession, "id"> = LiveSession>(
  queryKey: readonly unknown[],
  fetchPage: (page: number, pageSize: number) => Promise<LiveSessionPage<T>>,
  pageSize: number,
  enabled = true
) {
  const query = useInfiniteQuery({
    queryKey: [...queryKey, "paged", pageSize],
    queryFn: ({ pageParam }) => fetchPage(pageParam, pageSize),
    initialPageParam: 1,
    // Phân trang theo offset: còn trang sau khi số dòng đã đi qua (số trang x cỡ trang) chưa tới `total`.
    // Trang rỗng thì dừng để không hỏi mãi khi `total` lệch (buổi bị xoá giữa chừng).
    getNextPageParam: (last, pages) =>
      last.sessions.length > 0 && pages.length * pageSize < last.total ? pages.length + 1 : undefined,
    enabled,
  });
  // Buổi mới tạo trong lúc đang xem đẩy danh sách (sắp theo created_at DESC) lùi một vị trí, nên trang sau có thể
  // lặp lại buổi cuối của trang trước: bỏ trùng theo id.
  const seen = new Set<string>();
  const sessions = (query.data?.pages ?? []).flatMap((p) => p.sessions).filter((s) => !seen.has(s.id) && !!seen.add(s.id));
  const total = query.data?.pages.at(-1)?.total ?? 0;
  return { ...query, sessions, total };
}
