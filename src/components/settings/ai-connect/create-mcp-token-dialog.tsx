"use client";

import { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCreateMcpToken } from "@/hooks/queries/use-mcp-access";
import { getErrorMessage } from "@/lib/error-messages";
import type { McpConfig, McpCreatedToken } from "@/services/mcp-access.service";
import { McpScopePicker } from "./mcp-scope-picker";
import { McpTokenCreated } from "./mcp-token-created";

const EXPIRY_LABEL: Record<number, string> = { 7: "7 ngày", 30: "30 ngày", 90: "90 ngày", 365: "1 năm" };

/** Hộp thoại tạo token cá nhân: tên, phạm vi (mặc định các phạm vi không nhạy cảm), thời hạn; xong hiện token một lần. */
export function CreateMcpTokenDialog({ config, disabled }: { config: McpConfig; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const defaults = () => config.scopes.filter((s) => !s.sensitive && !s.write).map((s) => s.id);
  const [name, setName] = useState("Trợ lý AI của tôi");
  const [scopes, setScopes] = useState<string[]>(defaults);
  const [expiry, setExpiry] = useState(String(config.default_expiry_days));
  const [created, setCreated] = useState<McpCreatedToken | null>(null);
  const create = useCreateMcpToken();

  const reset = () => {
    setName("Trợ lý AI của tôi");
    setScopes(defaults());
    setExpiry(String(config.default_expiry_days));
    setCreated(null);
    create.reset();
  };

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) reset(); // đóng hộp thoại thì token rõ biến mất khỏi bộ nhớ trang
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    create.mutate(
      { name: name.trim(), scopes, expiry_days: Number(expiry) },
      { onSuccess: (data) => setCreated(data) },
    );
  };

  const canSubmit = name.trim().length > 0 && scopes.length > 0 && !create.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <Button type="button" onClick={() => setOpen(true)} disabled={disabled} className="gap-1.5 rounded-xl">
        <Plus className="h-4 w-4" aria-hidden />
        Tạo token
      </Button>
      <DialogContent className="max-h-[90vh] overflow-y-auto overflow-x-hidden sm:max-w-2xl [&>*]:min-w-0">
        {created ? (
          <>
            <DialogHeader>
              <DialogTitle>Đã tạo token “{created.token.name}”</DialogTitle>
              <DialogDescription>Dán token vào ứng dụng AI theo hướng dẫn bên dưới.</DialogDescription>
            </DialogHeader>
            <McpTokenCreated token={created.plaintext} mcpUrl={created.mcp_url} />
            <DialogFooter>
              <Button type="button" onClick={() => onOpenChange(false)} className="rounded-xl">
                Tôi đã lưu token
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={submit} className="space-y-5">
            <DialogHeader>
              <DialogTitle>Tạo token kết nối AI</DialogTitle>
              <DialogDescription>
                Token chỉ cho AI dùng các quyền bạn chọn. Với quyền thao tác, AI chỉ chuẩn bị và phải được bạn đồng ý từng lần mới thực hiện.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="mcp-token-name">Tên token</Label>
              <Input id="mcp-token-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Vd: Claude trên máy tính" />
            </div>
            <McpScopePicker scopes={config.scopes} selected={scopes} onChange={setScopes} idPrefix="mcp-create" />
            <div className="space-y-1.5">
              <Label htmlFor="mcp-token-expiry">Thời hạn</Label>
              <Select value={expiry} onValueChange={setExpiry}>
                <SelectTrigger id="mcp-token-expiry" className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {config.expiry_days.map((d) => (
                    <SelectItem key={d} value={String(d)}>
                      {EXPIRY_LABEL[d] ?? `${d} ngày`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {create.isError && (
              <p role="alert" className="text-sm text-destructive">
                {getErrorMessage(create.error, "Không tạo được token, bạn thử lại nhé.")}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl">
                Huỷ
              </Button>
              <Button type="submit" disabled={!canSubmit} className="gap-1.5 rounded-xl">
                {create.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                Tạo token
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
