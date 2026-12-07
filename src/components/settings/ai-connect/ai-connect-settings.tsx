"use client";

import { Bot, Info, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { SectionSkeleton } from "@/components/ui/page-skeletons";
import { useMcpApps, useMcpConfig, useMcpTokens, useRevokeAllMcp } from "@/hooks/queries/use-mcp-access";
import { getErrorMessage } from "@/lib/error-messages";
import { CreateMcpTokenDialog } from "./create-mcp-token-dialog";
import { McpCopyField } from "./mcp-copy-button";
import { McpAppList, McpTokenList } from "./mcp-connection-lists";
import { McpRevokeButton } from "./mcp-revoke-button";

/**
 * Cài đặt > Kết nối AI: nối trợ lý AI của chính người dùng (Claude, ChatGPT, Cursor...) với nền tảng qua MCP.
 * Cách 1 (ứng dụng Claude/ChatGPT): dán địa chỉ, đăng nhập và chọn quyền (OAuth). Cách 2 (công cụ cho lập trình viên):
 * token cá nhân. Quyền đọc và quyền thao tác (cần đồng ý từng lần) tách riêng, thu hồi có hiệu lực ngay, có nhật ký AI đã làm gì.
 */
export function AiConnectSettings() {
  const config = useMcpConfig();
  const tokens = useMcpTokens();
  const apps = useMcpApps();
  const revokeAll = useRevokeAllMcp();

  if (config.isLoading) return <SectionSkeleton />;
  if (config.isError || !config.data) {
    return <p className="text-sm text-destructive">Không tải được cài đặt kết nối AI, bạn thử lại sau nhé.</p>;
  }
  const cfg = config.data;
  const tokenList = tokens.data ?? [];
  const appList = apps.data ?? [];
  const atLimit = tokenList.length >= cfg.max_tokens;

  return (
    <div className="space-y-8">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-bold text-foreground">
          <Bot className="h-5 w-5 text-primary" aria-hidden />
          Kết nối AI
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Cho trợ lý AI của bạn (Claude, ChatGPT, Cursor...) xem lịch học, bài tập, điểm số... để hỏi đáp nhanh hơn, qua chuẩn
          MCP (Model Context Protocol).
        </p>
      </div>

      <div className="flex gap-3 rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
        <ul className="list-disc space-y-1 pl-4">
          <li>
            Mặc định AI chỉ <strong className="text-foreground">đọc</strong>. Quyền thao tác (gửi tin, sửa lịch dạy...) phải tự bật, và
            mỗi lần AI làm đều phải được bạn đồng ý. AI không bao giờ nộp bài hay thanh toán thay bạn.
          </li>
          <li>AI chỉ thấy phần bạn cho phép và không bao giờ vượt quyền của chính tài khoản (phụ huynh chỉ thấy những gì con cho phép).</li>
          <li>Thu hồi bất cứ lúc nào, có hiệu lực ngay. Mỗi lần AI đọc hay thao tác đều được ghi lại để bạn xem.</li>
        </ul>
      </div>

      {!cfg.allowed ? (
        <div className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          <Info className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          <p>
            Vai trò hiện tại không dùng được kết nối AI. Hãy chuyển sang vai trò học sinh, phụ huynh hoặc giáo viên (Cài đặt &gt; Tài
            khoản) rồi quay lại.
          </p>
        </div>
      ) : (
        <>
          <section className="space-y-3" aria-labelledby="mcp-apps-heading">
            <h3 id="mcp-apps-heading" className="text-base font-semibold text-foreground">
              Cách 1: Ứng dụng Claude, ChatGPT (khuyên dùng)
            </h3>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
              <li>Trong ứng dụng AI, mở phần thêm connector / máy chủ MCP tuỳ chỉnh (Claude: Cài đặt &gt; Connectors; ChatGPT: Cài đặt &gt; Connectors, chế độ nhà phát triển).</li>
              <li>Dán địa chỉ bên dưới, rồi đăng nhập tài khoản ForteX khi được hỏi.</li>
              <li>Chọn những gì AI được xem và bấm Cho phép.</li>
            </ol>
            <McpCopyField value={cfg.mcp_url} label="Chép địa chỉ" />
            <h4 className="pt-2 text-sm font-medium text-foreground">Ứng dụng đã kết nối</h4>
            {apps.isLoading ? <div className="h-16 animate-pulse rounded-2xl bg-muted" /> : <McpAppList apps={appList} />}
          </section>

          <section className="space-y-3" aria-labelledby="mcp-tokens-heading">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 id="mcp-tokens-heading" className="text-base font-semibold text-foreground">
                  Cách 2: Token cá nhân (Claude Code, Cursor, VS Code)
                </h3>
                <p className="text-sm text-muted-foreground">
                  Dành cho công cụ dùng tệp cấu hình. Tối đa {cfg.max_tokens} token đang hoạt động.
                </p>
              </div>
              <CreateMcpTokenDialog config={cfg} disabled={atLimit} />
            </div>
            {tokens.isLoading ? <div className="h-16 animate-pulse rounded-2xl bg-muted" /> : <McpTokenList tokens={tokenList} />}
          </section>
        </>
      )}

      {(tokenList.length > 0 || appList.length > 0) && (
        <div className="flex justify-end border-t border-border pt-4">
          <McpRevokeButton
            variant="outline"
            triggerLabel="Ngắt tất cả kết nối AI"
            title="Ngắt tất cả kết nối AI?"
            description="Mọi token và ứng dụng AI đang kết nối sẽ mất quyền truy cập ngay."
            confirmLabel="Ngắt tất cả"
            pending={revokeAll.isPending}
            onConfirm={() =>
              revokeAll.mutate(undefined, {
                onSuccess: () => toast.success("Đã ngắt tất cả kết nối AI."),
                onError: (e) => toast.error(getErrorMessage(e, "Không ngắt được kết nối.")),
              })
            }
          />
        </div>
      )}
    </div>
  );
}
