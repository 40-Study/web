"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { OptionSelect } from "@/components/common/option-select";
import {
  LINK_REQUEST_RATE_LIMIT_MESSAGE, parentLinkErrorMessage, useCreateLinkRequest,
} from "@/hooks/queries/use-parent-link";
import type { LinkRelationship } from "@/services/parent-link.service";
import { Label } from "@/components/ui/label";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Hôm nay theo giờ máy, dạng YYYY-MM-DD (giới hạn `max` của ô ngày sinh). */
function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const RELATIONSHIP_OPTIONS: { value: LinkRelationship; label: string }[] = [
  { value: "parent", label: "Bố/Mẹ" },
  { value: "guardian", label: "Người giám hộ" },
  { value: "grandparent", label: "Ông/Bà" },
];

/**
 * Phụ huynh tự gửi yêu cầu liên kết tới email tài khoản học sinh của con (Q4). Con phải đăng nhập
 * và xác nhận thì liên kết mới có hiệu lực — form nói rõ điều đó để phụ huynh không tưởng đã xong.
 */
export function LinkChildForm() {
  const [email, setEmail] = useState("");
  const [relationship, setRelationship] = useState<LinkRelationship>("parent");
  const [message, setMessage] = useState("");
  const [dob, setDob] = useState("");
  const [error, setError] = useState<string | null>(null);
  const create = useCreateLinkRequest();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!EMAIL_RE.test(trimmed)) {
      setError("Vui lòng nhập đúng email tài khoản học sinh của con.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || dob > todayISO()) {
      setError("Vui lòng nhập đúng ngày sinh của con.");
      return;
    }
    setError(null);
    create.mutate(
      { student_email: trimmed, relationship, message: message.trim() || undefined, student_date_of_birth: dob },
      {
        onSuccess: () => {
          setEmail("");
          setMessage("");
          setDob("");
        },
        onError: (err) =>
        setError(parentLinkErrorMessage(err, "Không gửi được yêu cầu, vui lòng thử lại.", LINK_REQUEST_RATE_LIMIT_MESSAGE)),
      }
    );
  };

  return (
    <form onSubmit={submit} noValidate className="bg-card rounded-2xl border border-border p-5 space-y-4">
      <div>
        <h2 className="text-base font-semibold text-foreground">Liên kết thêm con</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Nhập email tài khoản học sinh của con. Con cần đăng nhập và xác nhận thì bạn mới xem được tiến độ học tập.
        </p>
        <p className="text-sm text-muted-foreground mt-1">
          Ngày sinh bạn nhập sẽ thay ngày sinh trong hồ sơ của con khi con xác nhận. Con dưới 18 tuổi không tự tắt quyền
          xem hay tự huỷ liên kết được; chỉ bạn huỷ được.
        </p>
      </div>
      <div className="grid sm:grid-cols-[1fr_180px] gap-3">
        <div>
          <Label htmlFor="link-child-email" className="block leading-normal text-sm font-medium text-foreground mb-1">
            Email của con
          </Label>
          <Input
            id="link-child-email"
            type="email"
            autoComplete="off"
            placeholder="vd: con@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!error}
            aria-describedby={error ? "link-child-error" : undefined}
          />
        </div>
        <div>
          <Label htmlFor="link-child-relationship" className="block leading-normal text-sm font-medium text-foreground mb-1">
            Bạn là
          </Label>
          <OptionSelect
            id="link-child-relationship"
            value={relationship}
            onValueChange={(v) => setRelationship(v as LinkRelationship)}
            options={RELATIONSHIP_OPTIONS}
          />
        </div>
      </div>
      <div className="sm:max-w-[240px]">
        <Label htmlFor="link-child-dob" className="block leading-normal text-sm font-medium text-foreground mb-1">
          Ngày sinh của con
        </Label>
        <Input
          id="link-child-dob"
          type="date"
          max={todayISO()}
          value={dob}
          onChange={(e) => setDob(e.target.value)}
        />
      </div>
      <div>
        <Label htmlFor="link-child-message" className="block leading-normal text-sm font-medium text-foreground mb-1">
          Lời nhắn cho con (không bắt buộc)
        </Label>
        <Textarea
          id="link-child-message"
          rows={2}
          maxLength={500}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </div>
      {error && (
        <p id="link-child-error" role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>
      )}
      <Button type="submit" isLoading={create.isPending} loadingText="Đang gửi...">
        <UserPlus className="w-4 h-4 mr-2" />
        Gửi yêu cầu liên kết
      </Button>
    </form>
  );
}
