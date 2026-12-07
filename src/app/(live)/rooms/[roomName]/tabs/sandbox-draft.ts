/**
 * Bản nháp của cửa sổ code trong phòng học. Cửa sổ bị gỡ khỏi cây React mỗi lần đóng nên không có chỗ nào khác
 * giữ trạng thái; backend chưa có API lưu nháp sandbox, vì vậy nháp nằm ở localStorage của trình duyệt.
 * Khoá theo người dùng và theo ngữ cảnh để người khác/bài khác không dùng chung nháp.
 */

export interface SandboxDraftTab {
  id: string;
  fileName: string;
  code: string;
  langId: string;
}

export interface SandboxDraft {
  tabs: SandboxDraftTab[];
  activeTabId: string;
  stdin: string;
}

/** Ngữ cảnh mặc định: cửa sổ code tự do của phòng học (không gắn bài tập). */
export const FREE_SANDBOX_CONTEXT = 'free';

/** `null` khi chưa biết người dùng: không lưu để khỏi trộn nháp giữa các tài khoản. */
export function sandboxDraftKey(userId: string | null | undefined, context: string = FREE_SANDBOX_CONTEXT): string | null {
  if (!userId) return null;
  return `fortex:sandbox-draft:v1:${userId}:${context}`;
}

function isDraftTab(value: unknown, knownLangIds: readonly string[]): value is SandboxDraftTab {
  if (!value || typeof value !== 'object') return false;
  const t = value as Record<string, unknown>;
  return (
    typeof t.id === 'string' &&
    typeof t.fileName === 'string' &&
    typeof t.code === 'string' &&
    typeof t.langId === 'string' &&
    knownLangIds.includes(t.langId)
  );
}

/** Đọc nháp; trả `null` khi không có, hỏng, hoặc không còn tab hợp lệ (ngôn ngữ đã bị gỡ khỏi danh sách...). */
export function loadSandboxDraft(key: string | null, knownLangIds: readonly string[]): SandboxDraft | null {
  if (!key || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SandboxDraft> | null;
    if (!parsed || !Array.isArray(parsed.tabs)) return null;
    const tabs = parsed.tabs.filter((t) => isDraftTab(t, knownLangIds));
    if (tabs.length === 0) return null;
    const activeTabId = tabs.some((t) => t.id === parsed.activeTabId) ? (parsed.activeTabId as string) : tabs[0].id;
    return { tabs, activeTabId, stdin: typeof parsed.stdin === 'string' ? parsed.stdin : '' };
  } catch {
    return null;
  }
}

/** Ghi nháp; localStorage bị chặn hoặc đầy thì bỏ qua (cửa sổ vẫn dùng bình thường, chỉ không giữ được nháp). */
export function saveSandboxDraft(key: string | null, draft: SandboxDraft): void {
  if (!key || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    /* quota/bị chặn */
  }
}
