"use client";

import { useMemo, useState } from "react";
import { QueryState } from "@/components/common/query-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useOrgDetail } from "@/hooks/queries/use-org-area";
import { useOrgProfile, useUpdateOrgProfile } from "@/hooks/queries/use-org-settings";
import type { OrgProfile, UpdateOrgDTO } from "@/services/organization.service";
import {
  COMMON_TIMEZONES,
  DEFAULT_ORG_TIMEZONE,
  ORG_DESCRIPTION_MAX,
  describeOrgProfileError,
  timezoneLabel,
  validateOrgProfile,
  type OrgProfileErrors,
  type OrgProfileForm,
} from "../_lib/org-profile";

/**
 * Phần "Hồ sơ tổ chức": có quyền sửa hồ sơ thì là form (GET /organizations/:id/profile, PUT /organizations/:id); không có
 * thì chỉ xem (GET /organizations/:id).
 */
export function OrgProfileSection({ orgId, canEdit }: { orgId: string; canEdit: boolean }) {
  return (
    <section aria-labelledby="org-profile-heading" className="space-y-4">
      <div>
        <h3 id="org-profile-heading" className="text-lg font-semibold text-foreground">
          Hồ sơ tổ chức
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {canEdit
            ? "Tên, mô tả và múi giờ dùng cho lịch học của tổ chức."
            : "Bạn chỉ xem được hồ sơ. Chủ tổ chức hoặc Quản trị tổ chức mới sửa được."}
        </p>
      </div>
      {canEdit ? <EditableProfile orgId={orgId} /> : <ReadOnlyProfile orgId={orgId} />}
    </section>
  );
}

function ReadOnlyProfile({ orgId }: { orgId: string }) {
  const detail = useOrgDetail(orgId);
  const org = detail.data;
  return (
    <QueryState
      isLoading={detail.isLoading}
      isError={detail.isError}
      error={detail.error}
      hasData={org !== undefined}
      onRetry={() => detail.refetch()}
    >
      {org && (
        <dl className="grid gap-4 sm:grid-cols-[10rem_1fr]">
          <dt className="text-sm text-muted-foreground">Tên tổ chức</dt>
          <dd className="text-sm font-medium text-foreground">{org.name}</dd>
          <dt className="text-sm text-muted-foreground">Mô tả</dt>
          <dd className="whitespace-pre-line text-sm text-foreground">
            {org.description || "Chưa có mô tả"}
          </dd>
          <dt className="text-sm text-muted-foreground">Múi giờ</dt>
          <dd className="text-sm text-foreground">{timezoneLabel(org.timezone)}</dd>
        </dl>
      )}
    </QueryState>
  );
}

function EditableProfile({ orgId }: { orgId: string }) {
  const profile = useOrgProfile(orgId, true);
  // Giữ ngoài form: form dựng lại (key mới) ngay sau khi lưu nên state bên trong bị mất.
  const [saved, setSaved] = useState(false);
  return (
    <QueryState
      isLoading={profile.isLoading}
      isError={profile.isError}
      error={profile.isError ? describeOrgProfileError(profile.error) : undefined}
      hasData={profile.data !== undefined}
      onRetry={() => profile.refetch()}
    >
      {/* Dựng lại form khi hồ sơ trên máy chủ đổi (vừa lưu, hoặc đổi tổ chức). */}
      {profile.data && (
        <ProfileForm
          key={`${profile.data.id}-${profile.data.updated_at ?? ""}`}
          orgId={orgId}
          profile={profile.data}
          saved={saved}
          onSavedChange={setSaved}
        />
      )}
    </QueryState>
  );
}

function toForm(profile: OrgProfile): OrgProfileForm {
  return {
    name: profile.name ?? "",
    description: profile.description ?? "",
    timezone: profile.timezone || DEFAULT_ORG_TIMEZONE,
  };
}

function ProfileForm({
  orgId,
  profile,
  saved,
  onSavedChange,
}: {
  orgId: string;
  profile: OrgProfile;
  saved: boolean;
  onSavedChange: (saved: boolean) => void;
}) {
  const initial = useMemo(() => toForm(profile), [profile]);
  const [form, setForm] = useState<OrgProfileForm>(initial);
  const [errors, setErrors] = useState<OrgProfileErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const update = useUpdateOrgProfile(orgId);

  // Tổ chức đang dùng múi giờ ngoài danh sách thường dùng: vẫn hiện để không mất giá trị khi lưu.
  const timezones = COMMON_TIMEZONES.some((z) => z.value === initial.timezone)
    ? COMMON_TIMEZONES
    : [{ value: initial.timezone, label: initial.timezone }, ...COMMON_TIMEZONES];

  const changes: UpdateOrgDTO = {};
  if (form.name.trim() !== initial.name.trim()) changes.name = form.name.trim();
  if (form.description.trim() !== initial.description.trim())
    changes.description = form.description.trim();
  if (form.timezone !== initial.timezone) changes.timezone = form.timezone;
  const dirty = Object.keys(changes).length > 0;

  const set = (patch: Partial<OrgProfileForm>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    onSavedChange(false);
    setServerError(null);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const found = validateOrgProfile(form);
    setErrors(found);
    if (Object.keys(found).length > 0 || !dirty) return;
    try {
      // Chỉ gửi trường đã đổi: nhật ký tổ chức ghi danh sách trường đã gửi.
      await update.mutateAsync(changes);
      onSavedChange(true);
    } catch (error) {
      setServerError(describeOrgProfileError(error));
    }
  };

  return (
    <form onSubmit={submit} noValidate className="max-w-2xl space-y-5" aria-label="Hồ sơ tổ chức">
      <Input
        label="Tên tổ chức"
        value={form.name}
        onChange={(e) => set({ name: e.target.value })}
        error={errors.name}
        required
        maxLength={150}
        autoComplete="organization"
      />
      <Textarea
        label="Mô tả"
        value={form.description}
        onChange={(e) => set({ description: e.target.value })}
        error={errors.description}
        aria-invalid={errors.description ? true : undefined}
        helperText={`${form.description.trim().length}/${ORG_DESCRIPTION_MAX} ký tự`}
        rows={4}
      />
      <div className="space-y-2">
        <Label htmlFor="org-timezone" className="block">
          Múi giờ
        </Label>
        <Select value={form.timezone} onValueChange={(value) => set({ timezone: value })}>
          <SelectTrigger id="org-timezone" className="sm:w-80">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {timezones.map((z) => (
              <SelectItem key={z.value} value={z.value}>
                {z.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {serverError && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {serverError}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!dirty || update.isPending} isLoading={update.isPending}>
          Lưu thay đổi
        </Button>
        {dirty && (
          <Button
            type="button"
            variant="ghost"
            disabled={update.isPending}
            onClick={() => {
              setForm(initial);
              setErrors({});
              setServerError(null);
            }}
          >
            Hoàn tác
          </Button>
        )}
        <p role="status" className="text-sm text-muted-foreground">
          {saved ? "Đã lưu hồ sơ tổ chức." : ""}
        </p>
      </div>
    </form>
  );
}
