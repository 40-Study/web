import { serverApi, HttpError } from "@/lib/server-api";
import { forbiddenCodeFromBody } from "@/lib/meet/forbidden-code";

export interface JoinLivestreamResult {
  token?: string;
  server_url?: string;
  room_name?: string;
  /** Chủ phòng của phiên — dùng để hiện ngay giao diện host (backend vẫn kiểm quyền mọi thao tác host). */
  host_id?: string;
  /** `true` khi người gọi chính là host (backend tính từ access token). */
  is_host?: boolean;
  /** `true` khi người gọi điều hành được phòng (host, đồng giảng viên, trợ giảng, admin): hiện công cụ quản lý cho cả họ. */
  can_manage?: boolean;
}

export interface CurrentUser {
  id: string;
  full_name?: string;
  username: string;
}

export interface JoinAttempt {
  result: JoinLivestreamResult | null;
  user?: CurrentUser;
  /**
   * Mã lỗi 403 uy quyền (issue #58 review vòng 2, §7.4) — `NOT_SESSION_MEMBER`,
   * `KICKED`, `NOT_SESSION_HOST`, v.v. Chỉ có giá trị khi backend trả 403; các
   * lỗi khác (401 chưa đăng nhập, phiên chưa live) không có mã này.
   */
  forbiddenCode?: string;
  /**
   * Mã lỗi 409 của API tham gia (`SESSION_FULL` phòng đầy, `SESSION_NOT_LIVE`, `SESSION_ENDED`, `SESSION_CANCELLED`) để
   * màn "chưa vào được" nói đúng lý do (phòng đầy khác hẳn chưa bắt đầu). Chỉ có khi backend trả 409 kèm `code`.
   */
  conflictCode?: string;
}

/**
 * Tách khỏi `page.tsx` (review vòng 2 web PR #18, I4) để test được trực tiếp
 * mà không phải import cả Server Component (kéo theo `RoomClient.tsx` — client
 * component nặng dùng LiveKit).
 */
export async function joinLivestream(sessionId: string): Promise<JoinAttempt> {
  try {
    const me = await serverApi.get<CurrentUser>("/auth/me");
    // Không gửi user_id trong body — backend lấy danh tính từ access token
    // (issue #58 review vòng 2, §7.1). Gửi user_id ở đây cho phép mạo danh
    // người khác khi tham gia phiên live.
    const result = await serverApi.post<JoinLivestreamResult>(`/livestream/${sessionId}/join`, {
      name: me.full_name || me.username,
    });
    return { result, user: me };
  } catch (err) {
    if (err instanceof HttpError && err.status === 403) {
      return { result: null, forbiddenCode: forbiddenCodeFromBody(err.body) };
    }
    if (err instanceof HttpError && err.status === 409) {
      // `HttpError.body` là JSON gốc: lỗi nghiệp vụ đã biết có thêm `code` ngoài `message`.
      const code = (err.body as { code?: unknown } | undefined)?.code;
      return { result: null, conflictCode: typeof code === "string" ? code : undefined };
    }
    return { result: null };
  }
}
