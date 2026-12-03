/**
 * API công khai + học viên của "Cuộc thi" (contract §2.2 #1, #2, #7, #12–#17). Quản lý (giảng
 * viên/admin) nằm ở `contest-manage.service.ts` của lane W2.
 *
 * TẠI SAO không dùng thẳng `apiClient`: interceptor dùng chung (`lib/api-client.ts`) đổi 403/404
 * thành `ForbiddenError`/`NotFoundError` với code cứng "FORBIDDEN"/"NOT_FOUND", làm rơi mất
 * `code` nghiệp vụ (`CONTEST_COURSE_REQUIRED`, `CONTEST_RESULT_NOT_FOUND`...) mà màn hình cần để
 * nói đúng lý do. Ở đây tự nhận các status nghiệp vụ (400/403/404/409) bằng `validateStatus` rồi
 * ném `ContestApiError` giữ nguyên `code`. 401 (refresh token), 429, 5xx và mất mạng vẫn đi qua
 * interceptor như mọi request khác.
 */
import type { AxiosRequestConfig } from "axios";
import { api } from "@/lib/api-client";
import { ApiError } from "@/lib/errors";
import type {
  ContestCertificate,
  ContestDetail,
  ContestLeaderboardPage,
  ContestListParams,
  ContestMyResult,
  ContestMySummary,
  ContestPage,
  ContestStartResult,
  ContestSubmitRequest,
  ContestSubmitResult,
  ContestSummary,
  MyParticipation,
} from "@/types/contest";

/** Status nghiệp vụ backend trả `{message, code}` (§2.4) — service tự xử lý thay interceptor. */
const BUSINESS_ERROR_STATUSES = new Set([400, 403, 404, 409]);

interface ErrorBody {
  message?: string;
  code?: string;
  errors?: unknown[];
  /** Chi tiết máy đọc được của lỗi nghiệp vụ (vd. voucher không phát được khi chốt, ĐÍNH CHÍNH 3). */
  details?: unknown;
}

type Envelope<T> = { message: string; data: T };

export class ContestApiError extends ApiError {
  /**
   * `details` thô từ body lỗi. Không dùng `ApiError.details` (kiểu `Record<string, string[]>` cho lỗi
   * validate) vì shape khác nhau; nơi dùng tự kiểm shape trước khi đọc.
   */
  public readonly payload?: unknown;
  /** Lỗi theo từng trường của 400 validate (`errors: [{field, message}]`); rỗng khi body không có. */
  public readonly fieldErrors: ContestFieldError[];

  constructor(status: number, code: string, message: string, payload?: unknown, fieldErrors: ContestFieldError[] = []) {
    super(status, code, message);
    this.name = "ContestApiError";
    this.payload = payload;
    this.fieldErrors = fieldErrors;
  }
}

export interface ContestFieldError {
  field: string;
  message: string;
}

/** `errors[]` của body lỗi -> các mục có `message` là chuỗi (bỏ qua mục sai dạng). */
function fieldErrorsOf(body: ErrorBody | undefined): ContestFieldError[] {
  if (!Array.isArray(body?.errors)) return [];
  return body.errors.flatMap((item) => {
    const { field, message } = (item ?? {}) as { field?: unknown; message?: unknown };
    return typeof message === "string" && message.trim()
      ? [{ field: typeof field === "string" ? field : "", message: message.trim() }]
      : [];
  });
}

/** Mã thay thế khi body lỗi không có `code` (lỗi validate, 404 route không tồn tại). */
function fallbackCode(status: number, body: ErrorBody | undefined): string {
  if (status === 400 && Array.isArray(body?.errors)) return "VALIDATION_FAILED";
  if (status === 403) return "FORBIDDEN";
  if (status === 404) return "NOT_FOUND";
  return "UNKNOWN";
}

/**
 * Export để `contest-manage.service.ts` (W2) dùng CHUNG một cách xử lý lỗi — màn quản lý cũng cần
 * `code` của 403/404 (`CONTEST_FORBIDDEN`, `CONTEST_NOT_FOUND`) mà interceptor làm rơi.
 */
export async function contestRequest<T>(config: AxiosRequestConfig): Promise<T> {
  const res = await api.request<Envelope<T> | ErrorBody>({
    ...config,
    validateStatus: (status) => (status >= 200 && status < 300) || BUSINESS_ERROR_STATUSES.has(status),
  });
  if (res.status >= 400) {
    const body = res.data as ErrorBody | undefined;
    throw new ContestApiError(
      res.status,
      body?.code ?? fallbackCode(res.status, body),
      body?.message ?? "",
      body?.details,
      fieldErrorsOf(body)
    );
  }
  return (res.data as Envelope<T>).data;
}

export const contestService = {
  /** #1 — công khai, không middleware. */
  list: (params?: ContestListParams) =>
    contestRequest<ContestPage<ContestSummary>>({ method: "GET", url: "/contests", params }),

  /** #2 — cuộc thi mình đã đăng ký. */
  listMine: (params?: { page?: number; limit?: number }) =>
    contestRequest<ContestPage<ContestMySummary>>({ method: "GET", url: "/contests/me", params }),

  /** #7 — OptionalAuth: khách không có cookie nhận `viewer` của khách. */
  getBySlug: (slug: string) =>
    contestRequest<ContestDetail>({ method: "GET", url: `/contests/${encodeURIComponent(slug)}` }),

  join: (contestId: string) =>
    contestRequest<MyParticipation>({ method: "POST", url: `/contests/${contestId}/join` }),

  /** Idempotent: đang làm dở thì backend trả lại ĐÚNG attempt cũ (§4.1). */
  start: (contestId: string) =>
    contestRequest<ContestStartResult>({ method: "POST", url: `/contests/${contestId}/start` }),

  submit: (contestId: string, body: ContestSubmitRequest) =>
    contestRequest<ContestSubmitResult>({ method: "POST", url: `/contests/${contestId}/submit`, data: body }),

  myResult: (contestId: string) =>
    contestRequest<ContestMyResult>({ method: "GET", url: `/contests/${contestId}/my-result` }),

  leaderboard: (contestId: string, params?: { page?: number; limit?: number }) =>
    contestRequest<ContestLeaderboardPage>({ method: "GET", url: `/contests/${contestId}/leaderboard`, params }),

  certificate: (contestId: string) =>
    contestRequest<ContestCertificate>({ method: "GET", url: `/contests/${contestId}/certificate` }),
};
