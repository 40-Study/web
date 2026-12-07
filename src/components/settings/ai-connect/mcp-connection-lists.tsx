"use client";

import { KeyRound, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { useRevokeMcpApp, useRevokeMcpToken } from "@/hooks/queries/use-mcp-access";
import { getErrorMessage } from "@/lib/error-messages";
import { formatVnDate, formatVnDateTime } from "@/lib/vn-datetime";
import type { McpConnectedApp, McpToken } from "@/services/mcp-access.service";
import { McpActivityDialog } from "./mcp-activity-dialog";
import { McpRevokeButton } from "./mcp-revoke-button";
import { scopeLabel } from "./mcp-scope-picker";

const ROLE_LABEL: Record<string, string> = { STUDENT: "Học sinh", PARENT: "Phụ huynh", TEACHER: "Giáo viên" };

function ScopeBadges({ scopes }: { scopes: string[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {scopes.map((s) => (
        <Badge key={s} variant="secondary" className="font-normal">
          {scopeLabel(s)}
        </Badge>
      ))}
    </div>
  );
}

function lastUsed(value: string | null): string {
  return value ? `Dùng lần cuối ${formatVnDateTime(value)}` : "Chưa dùng";
}

export function McpTokenList({ tokens }: { tokens: McpToken[] }) {
  const revoke = useRevokeMcpToken();
  if (tokens.length === 0) {
    return <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">Chưa có token nào.</p>;
  }
  return (
    <ul className="space-y-3">
      {tokens.map((t) => (
        <li key={t.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-start">
          <KeyRound className="hidden h-5 w-5 shrink-0 text-muted-foreground sm:block" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-medium text-foreground">{t.name}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              <code className="font-mono">{t.token_prefix}</code> · {ROLE_LABEL[t.role] ?? t.role} · {lastUsed(t.last_used_at)}
              {t.expires_at && ` · Hết hạn ${formatVnDate(t.expires_at)}`}
            </p>
            <ScopeBadges scopes={t.scopes} />
          </div>
          <div className="flex shrink-0 gap-1">
            <McpActivityDialog kind="token" id={t.id} name={t.name} />
            <McpRevokeButton
              triggerLabel="Thu hồi"
              title={`Thu hồi token “${t.name}”?`}
              description="Ứng dụng AI đang dùng token này sẽ mất quyền truy cập ngay. Việc này không hoàn tác được."
              confirmLabel="Thu hồi"
              pending={revoke.isPending && revoke.variables === t.id}
              onConfirm={() =>
                revoke.mutate(t.id, {
                  onSuccess: () => toast.success("Đã thu hồi token."),
                  onError: (e) => toast.error(getErrorMessage(e, "Không thu hồi được token.")),
                })
              }
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function McpAppList({ apps }: { apps: McpConnectedApp[] }) {
  const revoke = useRevokeMcpApp();
  if (apps.length === 0) {
    return <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">Chưa có ứng dụng nào được kết nối.</p>;
  }
  return (
    <ul className="space-y-3">
      {apps.map((a) => (
        <li key={a.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-start">
          <Sparkles className="hidden h-5 w-5 shrink-0 text-muted-foreground sm:block" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-medium text-foreground">{a.client_name}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {ROLE_LABEL[a.role] ?? a.role} · Kết nối {formatVnDate(a.created_at)} · {lastUsed(a.last_used_at)}
            </p>
            <ScopeBadges scopes={a.scopes} />
          </div>
          <div className="flex shrink-0 gap-1">
            <McpActivityDialog kind="app" id={a.id} name={a.client_name} />
            <McpRevokeButton
              triggerLabel="Ngắt kết nối"
              title={`Ngắt kết nối “${a.client_name}”?`}
              description="Ứng dụng sẽ mất quyền truy cập ngay. Muốn dùng lại, bạn kết nối lại từ ứng dụng đó."
              confirmLabel="Ngắt kết nối"
              pending={revoke.isPending && revoke.variables === a.id}
              onConfirm={() =>
                revoke.mutate(a.id, {
                  onSuccess: () => toast.success("Đã ngắt kết nối ứng dụng."),
                  onError: (e) => toast.error(getErrorMessage(e, "Không ngắt được kết nối.")),
                })
              }
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
