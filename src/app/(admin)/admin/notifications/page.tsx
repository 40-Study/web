"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useSystemRoles } from "@/hooks/use-system-roles";
import { getSystemRoleLabel } from "@/lib/role-labels";
import {
  BROADCAST_MAX_PER_HOUR,
  isBroadcastAudienceComplete,
  useBroadcastPreview,
  useSendBroadcast,
} from "@/hooks/queries/use-admin-broadcast";
import type { BroadcastAudience, BroadcastNotificationType } from "@/services/notification.service";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { OptionSelect } from "@/components/admin/option-select";
import { Label } from "@/components/ui/label";

// Khớp BroadcastRequestDTO ở backend (dto/broadcast_dto.go).
const TITLE_MAX = 255;
const CONTENT_MAX = 2000;

// Chủ tổ chức nằm ở vai trò tổ chức, không phải vai trò hệ thống, nên phát thông báo theo vai trò không chạm tới họ (QA4-A01).
const NON_BROADCAST_ROLES = new Set(["ORG_OWNER"]);

const TYPE_OPTIONS = [
  { value: "system", label: "Hệ thống" },
  { value: "promotion", label: "Khuyến mãi" },
];

export default function AdminBroadcastNotificationsPage() {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [audience, setAudience] = useState<BroadcastAudience>("all");
  const [roles, setRoles] = useState<string[]>([]);
  const [type, setType] = useState<BroadcastNotificationType>("system");
  const [confirmOpen, setConfirmOpen] = useState(false);

  const rolesQuery = useSystemRoles();
  const preview = useBroadcastPreview(audience, roles, type);
  const send = useSendBroadcast();

  const count = preview.data?.recipient_count;
  const audienceReady = isBroadcastAudienceComplete(audience, roles);
  const hasText = title.trim() !== "" && content.trim() !== "";
  // Không cho gửi khi chưa biết (hoặc không có) người nhận: số trong hộp xác nhận phải là số thật.
  const canSubmit = hasText && audienceReady && !!count && !preview.isFetching && !send.isPending;

  const toggleRole = (name: string) =>
    setRoles((prev) => (prev.includes(name) ? prev.filter((r) => r !== name) : [...prev, name]));

  const onConfirm = () => {
    send.mutate(
      {
        title: title.trim(),
        content: content.trim(),
        audience,
        roles: audience === "roles" ? roles : undefined,
        notification_type: type,
      },
      {
        onSuccess: () => {
          setTitle("");
          setContent("");
        },
        onSettled: () => setConfirmOpen(false),
      }
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Thông báo hệ thống</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Gửi thông báo tới toàn bộ người dùng hoặc theo vai trò. Chỉ tài khoản đang hoạt động nhận được.
        </p>
      </div>

      <form
        className="space-y-5 rounded-xl border bg-card p-5 shadow-sm dark:border-gray-800"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSubmit) setConfirmOpen(true);
        }}
      >
        <div>
          <Input
            label="Tiêu đề"
            value={title}
            maxLength={TITLE_MAX}
            onChange={(e) => setTitle(e.target.value)}
            helperText={`${title.length}/${TITLE_MAX} ký tự`}
          />
        </div>
        <div>
          <Textarea
            label="Nội dung"
            rows={5}
            value={content}
            maxLength={CONTENT_MAX}
            onChange={(e) => setContent(e.target.value)}
            helperText={`${content.length}/${CONTENT_MAX} ký tự. Chỉ hỗ trợ văn bản thường.`}
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-foreground">Đối tượng nhận</legend>
          <RadioGroup
            name="audience"
            aria-label="Đối tượng nhận"
            value={audience}
            onValueChange={(next) => setAudience(next as BroadcastAudience)}
            className="gap-2"
          >
            <Label className="flex items-center gap-2 text-sm leading-normal font-normal">
              <RadioGroupItem value="all" />
              Tất cả người dùng
            </Label>
            <Label className="flex items-center gap-2 text-sm leading-normal font-normal">
              <RadioGroupItem value="roles" />
              Theo vai trò
            </Label>
          </RadioGroup>
          {audience === "roles" && (
            <div className="ml-6 space-y-1" role="group" aria-label="Vai trò nhận thông báo">
              {rolesQuery.isLoading && <p className="text-sm text-muted-foreground">Đang tải vai trò...</p>}
              {rolesQuery.isError && (
                <p className="text-sm text-red-600 dark:text-red-400">
                  Không tải được danh sách vai trò.{" "}
                  <Button
                    type="button"
                    variant="link"
                    className="h-auto p-0 text-sm text-red-600 underline dark:text-red-400"
                    onClick={() => rolesQuery.refetch()}
                  >
                    Thử lại
                  </Button>
                </p>
              )}
              {rolesQuery.data?.filter((role) => !NON_BROADCAST_ROLES.has(role.name)).map((role) => (
                <Label key={role.id} className="flex items-center gap-2 text-sm leading-normal font-normal">
                  <Checkbox checked={roles.includes(role.name)} onCheckedChange={() => toggleRole(role.name)} />
                  {getSystemRoleLabel(role.name)}
                </Label>
              ))}
            </div>
          )}
        </fieldset>

        <div className="max-w-xs">
          <Label htmlFor="broadcast-type" className="mb-2 block text-sm font-medium leading-normal">
            Loại thông báo
          </Label>
          <OptionSelect
            id="broadcast-type"
            value={type}
            onValueChange={(next) => setType(next as BroadcastNotificationType)}
            options={TYPE_OPTIONS}
          />
          {type === "promotion" && (
            <p className="mt-1.5 text-xs text-muted-foreground">
              Người dùng đã tắt nhận thông báo khuyến mãi sẽ không nằm trong số người nhận.
            </p>
          )}
        </div>

        <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
          {!audienceReady
            ? "Chọn ít nhất một vai trò để xem số người nhận."
            : preview.isError
              ? "Không đếm được số người nhận. Vui lòng thử lại."
              : count === undefined
                ? "Đang đếm số người nhận..."
                : count === 0
                  ? "Không có người nhận nào phù hợp."
                  : `Sẽ gửi tới ${count} người.`}
        </p>

        <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>Thông báo đã gửi không thể thu hồi. Mỗi quản trị viên gửi tối đa {BROADCAST_MAX_PER_HOUR} đợt mỗi giờ.</p>
        </div>

        <Button type="submit" disabled={!canSubmit} isLoading={send.isPending}>
          Gửi thông báo
        </Button>
      </form>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Gửi tới ${count ?? 0} người?`}
        description="Thông báo đã gửi không thể thu hồi. Hãy kiểm tra lại tiêu đề, nội dung và đối tượng nhận."
        confirmLabel="Gửi thông báo"
        pending={send.isPending}
        onConfirm={onConfirm}
      />
    </div>
  );
}
