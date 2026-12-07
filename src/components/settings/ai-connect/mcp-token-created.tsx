"use client";

import { AlertTriangle } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { buildMcpSnippets } from "@/lib/mcp-client-snippets";
import { McpCopyButton, McpCopyField } from "./mcp-copy-button";

/** Token vừa tạo: hiện MỘT lần, kèm đoạn cấu hình cho từng ứng dụng AI. */
export function McpTokenCreated({ token, mcpUrl }: { token: string; mcpUrl: string }) {
  const snippets = buildMcpSnippets(mcpUrl, token);
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <p>
          Token chỉ hiện <strong>một lần</strong>. Hãy sao chép ngay và giữ kín như mật khẩu: ai có token đều đọc được dữ liệu
          trong các quyền bạn đã chọn. Mất token thì thu hồi và tạo token mới.
        </p>
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-medium text-foreground">Token</p>
        <McpCopyField value={token} />
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-medium text-foreground">Địa chỉ máy chủ MCP</p>
        <McpCopyField value={mcpUrl} />
      </div>
      {snippets.length > 0 && (
        <Tabs defaultValue={snippets[0].id} className="min-w-0">
          <TabsList className="flex h-auto flex-wrap justify-start">
            {snippets.map((s) => (
              <TabsTrigger key={s.id} value={s.id}>
                {s.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {snippets.map((s) => (
            <TabsContent key={s.id} value={s.id} className="min-w-0 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">{s.where}</p>
                <McpCopyButton value={s.code} />
              </div>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-all rounded-xl bg-muted p-3 text-xs text-foreground">
                <code>{s.code}</code>
              </pre>
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  );
}
