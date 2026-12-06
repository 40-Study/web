"use client";

import { useEffect, useMemo, useState } from "react";
import {
  useSystemRolesWithUserCounts,
  usePermissions,
  useCreateSystemRole,
  useUpdateSystemRole,
  useDeleteSystemRole,
  useSystemRoleUsers,
  useSystemRolePermissions,
  useSetSystemRolePermissions,
  useAssignSystemRoleToUser,
  useRevokeSystemRoleFromUser,
} from "@/hooks/queries/use-admin";
import { Can } from "@/components/guards";
import { PersonPicker } from "@/components/classes/person-picker";
import { userService } from "@/services/user.service";
import { PERMISSIONS, SYSTEM_ROLES } from "@/lib/permissions";
import { getSystemRoleLabel } from "@/lib/role-labels";
import type { SystemRole, UserSystemRoleItem } from "@/services/role.service";
import { Button } from "@/components/ui/button";
import { QueryState } from "@/components/common/query-state";
import { Skeleton } from "@/components/ui/skeleton";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { formatVnDateTime } from "../_lib/format-vn-datetime";
import { ORG_SCOPED_ROLE_HINT, isOrgScopedSystemRole, roleUserCountLabel } from "../_lib/org-scoped-role";
import Link from "next/link";
import { ROLE_NAME_EXISTS_MESSAGE, isRoleNameTakenError } from "../_lib/role-name-taken";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { PermissionMatrix } from "@/components/roles/permission-matrix";

// A1: vai trò hệ thống dựng sẵn (seed từ data/roles.json) không xoá được — backend trả 409
// SYSTEM_ROLE_PROTECTED. Danh sách lấy từ SYSTEM_ROLES (SSOT dùng chung) thay vì hardcode.
const BUILT_IN_ROLE_NAMES = new Set<string>(Object.values(SYSTEM_ROLES));
const BUILT_IN_ROLE_HINT = "Vai trò hệ thống dựng sẵn, không thể xoá";

type RoleFormState = {
  id?: string;
  name: string;
  description: string;
  // Tên (name) các quyền đã tick — khớp field permsData[].name, đổi sang permission_id khi gửi API.
  permissions: string[];
};

const emptyRoleForm: RoleFormState = { name: "", description: "", permissions: [] };

// QA3-03: backend DTO yêu cầu tên ≥ 2 ký tự (dto.CreateSystemRoleRequest min=2). Web chặn trước để
// "   " hay "a" không được gửi đi và ô trống không còn "bấm mà không có phản hồi".
const ROLE_NAME_MIN_LENGTH = 2;
const ROLE_NAME_ERROR = `Tên vai trò phải có ít nhất ${ROLE_NAME_MIN_LENGTH} ký tự (không tính khoảng trắng).`;

const USER_STATUS_LABEL: Record<UserSystemRoleItem["status"], string> = {
  active: "Đang hoạt động",
  suspended: "Tạm ngưng",
  revoked: "Đã gỡ",
};


export default function RolesPage() {
  const {
    roles: rolesWithCounts,
    isLoading: rolesLoading,
    isError: rolesError,
    hasRolesData,
    refetch: refetchRoles,
  } = useSystemRolesWithUserCounts();
  const {
    data: permsData = [],
    isLoading: permsLoading,
    isError: permsError,
    error: permsErrorDetail,
    refetch: refetchPerms,
  } = usePermissions();
  const createRole = useCreateSystemRole();
  const updateRole = useUpdateSystemRole();
  const deleteRole = useDeleteSystemRole();
  const setRolePermissions = useSetSystemRolePermissions();

  const [roleForm, setRoleForm] = useState<RoleFormState>(emptyRoleForm);
  const [nameError, setNameError] = useState<string | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  // Xác nhận trước khi xoá (H-09) — xoá role/gỡ user không còn kích hoạt mutation ngay khi click.
  const [confirmDeleteRole, setConfirmDeleteRole] = useState<SystemRole | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<UserSystemRoleItem | null>(null);

  // QA4-A04: chọn lại khi role đang chọn không còn trong danh sách (vừa xoá: hook gỡ nó khỏi cache NGAY khi xoá
  // xong). Trước đây removeRole xoá lựa chọn trước khi mutation xong, rồi effect chọn lại role đầu tiên — mà role
  // vừa tạo/đang xoá thường đứng đầu — và GET users của id đã xoá → 404.
  useEffect(() => {
    setSelectedRoleId((prev) =>
      prev && rolesWithCounts.some((r) => r.id === prev) ? prev : rolesWithCounts[0]?.id || null
    );
  }, [rolesWithCounts]);

  const selectedRole = useMemo(
    () => rolesWithCounts.find((item) => item.id === selectedRoleId) || null,
    [rolesWithCounts, selectedRoleId]
  );
  // Chỉ tải người giữ vai trò cho id còn trong danh sách, kể cả ở lượt render trước khi effect trên chọn lại.

  const {
    data: roleUsersPage,
    isLoading: usersLoading,
    isError: usersError,
  } = useSystemRoleUsers(selectedRole?.id ?? null);
  const roleUsers = roleUsersPage?.user_system_roles ?? [];

  const assignUser = useAssignSystemRoleToUser();
  const revokeUser = useRevokeSystemRoleFromUser();

  // A-P1-2: nạp lại đúng quyền hiện có của role khi mở "Sửa role" (trước đây luôn set []).
  const { data: editingRolePermissions, isLoading: editingPermsLoading } = useSystemRolePermissions(roleForm.id ?? null);
  // Đang nạp danh sách quyền (hoặc quyền hiện có của vai trò đang sửa): không hiện ô chọn trống và không cho lưu khi quyền chưa về.
  const permissionsPending = permsLoading || (!!roleForm.id && editingPermsLoading);
  useEffect(() => {
    if (roleForm.id && editingRolePermissions) {
      setRoleForm((prev) =>
        prev.id === roleForm.id ? { ...prev, permissions: editingRolePermissions.map((p) => p.name) } : prev
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roleForm.id, editingRolePermissions]);

  const submitRole = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = roleForm.name.trim();
    if (name.length < ROLE_NAME_MIN_LENGTH) {
      setNameError(ROLE_NAME_ERROR);
      return;
    }
    setNameError(null);

    const description = roleForm.description.trim();
    const payload = {
      name,
      description: description || undefined,
    };
    const permissionIds = permsData
      .filter((perm) => roleForm.permissions.includes(perm.name))
      .map((perm) => perm.id);

    // QA7-A02: lỗi không được thoát khỏi handler thành unhandled rejection. Toast chung đã do mutation hiện; ở đây
    // chỉ giữ nguyên form để sửa và, khi trùng tên, chỉ thẳng vào ô tên.
    try {
      if (roleForm.id) {
        // Sửa role: PUT thông tin + PUT permissions (replace toàn bộ, kể cả khi bỏ tick hết).
        await updateRole.mutateAsync({ roleId: roleForm.id, data: payload });
        await setRolePermissions.mutateAsync({ roleId: roleForm.id, permissionIds });
      } else {
        // Tạo role: chỉ gọi thêm API gán quyền nếu có tick — tránh 1 request rỗng vô ích.
        const created = await createRole.mutateAsync(payload);
        if (permissionIds.length > 0) {
          await setRolePermissions.mutateAsync({ roleId: created.id, permissionIds });
        }
      }
    } catch (error) {
      if (isRoleNameTakenError(error)) setNameError(ROLE_NAME_EXISTS_MESSAGE);
      return;
    }

    setRoleForm(emptyRoleForm);
  };

  const resetRoleForm = () => {
    setRoleForm(emptyRoleForm);
    setNameError(null);
  };

  const togglePermission = (perm: string) => {
    setRoleForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(perm)
        ? prev.permissions.filter((item) => item !== perm)
        : [...prev.permissions, perm],
    }));
  };

  const startEditRole = (role: SystemRole) => {
    // permissions để [] tạm thời — useEffect ở trên sẽ nạp lại quyền THẬT của role này khi
    // useSystemRolePermissions(role.id) trả dữ liệu.
    setRoleForm({ id: role.id, name: role.name, description: role.description || "", permissions: [] });
    setNameError(null);
  };

  const removeRole = (roleId: string) => {
    deleteRole.mutate(roleId);
    // Đang sửa chính role vừa xoá: bỏ form để không tải quyền của id không còn tồn tại.
    if (roleForm.id === roleId) resetRoleForm();
  };

  // A4: tên/email người giữ vai trò nếu backend trả (RoleMemberDTO); không có thì rơi về user_id
  // (kèm nhãn để admin biết đó là UUID chứ không phải tên).
  const memberLabel = (u: UserSystemRoleItem) =>
    u.user?.full_name || u.user?.user_name || u.user?.email || u.user_id;
  const memberEmail = (u: UserSystemRoleItem) => u.user?.email;

  // ADM-A4: tìm người theo tên/email (GET /users?keyword=) thay vì dán UUID. Người đã giữ vai trò bị loại ở ô chọn.
  const searchUsers = async (keyword: string) => {
    const page = await userService.list({ keyword: keyword || undefined, page: 1, limit: 10 });
    return page.items.map((u) => ({
      id: u.id,
      name: u.full_name || u.user_name || u.email,
      detail: u.email,
    }));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Quản lý vai trò &amp; người dùng</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Xem danh sách vai trò, số người dùng theo vai trò, và gán hoặc gỡ vai trò khỏi người dùng.
        </p>
      </div>

      {/* QA6-A02: cột `auto` giãn theo email dài trong person-picker (truncate không hạ min-content) → tràn 57px ở 390. */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          {/* QA9-ADMIN-01: GET /system-roles lỗi không được trông như "chưa có vai trò nào". Hộp lỗi chỉ hiện khi chưa có
              dữ liệu cache (như /courses); có dữ liệu cũ thì giữ danh sách kèm thông báo "Thử lại" (Q10-ADMIN-01). */}
          <QueryState
            isLoading={rolesLoading}
            isError={rolesError}
            hasData={hasRolesData}
            onRetry={() => refetchRoles()}
            loadingFallback={[1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-lg bg-muted" />)}
          >
            {rolesWithCounts.map((role) => {
              const active = selectedRole?.id === role.id;
              const protectedRole = BUILT_IN_ROLE_NAMES.has(role.name);

              return (
                <div key={role.id} className={`rounded-lg bg-card p-4 shadow-sm ${active ? "ring-2 ring-primary-200" : ""}`}>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto w-full flex-col items-stretch justify-start whitespace-normal rounded-none p-0 text-left text-base font-normal hover:bg-transparent"
                    onClick={() => setSelectedRoleId(role.id)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <h2 className="font-medium text-foreground">{getSystemRoleLabel(role.name)}</h2>
                        <Badge variant="outline" className="rounded px-1.5 font-mono text-[11px]">{role.name}</Badge>
                      </div>
                      <Badge
                        variant={role.userCountError ? "warning" : "outline"}
                        className="shrink-0"
                        title={
                          isOrgScopedSystemRole(role.name)
                            ? ORG_SCOPED_ROLE_HINT
                            : role.userCountError
                              ? "Không tải được số người dùng (thiếu quyền hoặc lỗi API)"
                              : undefined
                        }
                      >
                        {roleUserCountLabel(role)}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{role.description || "Không có mô tả"}</p>
                    {isOrgScopedSystemRole(role.name) && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">{ORG_SCOPED_ROLE_HINT}</p>}
                  </Button>

                  <Can permission={PERMISSIONS.MANAGE_ROLES}>
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" variant="outline" aria-label={`Sửa vai trò ${getSystemRoleLabel(role.name)}`} onClick={() => startEditRole(role)}>
                        Sửa vai trò
                      </Button>
                      <Button
                        size="sm"
                        variant="destructiveGhost"
                        // A1: vai trò hệ thống dựng sẵn không xoá được (backend 409 SYSTEM_ROLE_PROTECTED).
                        aria-label={`Xoá vai trò ${getSystemRoleLabel(role.name)}`}
                        disabled={protectedRole}
                        title={protectedRole ? BUILT_IN_ROLE_HINT : undefined}
                        onClick={() => setConfirmDeleteRole(role)}
                      >
                        Xoá vai trò
                      </Button>
                    </div>
                  </Can>
                </div>
              );
            })}
          </QueryState>
        </div>

        <div className="min-w-0 space-y-4">
          <Can permission={PERMISSIONS.MANAGE_ROLES}>
            <form onSubmit={submitRole} className="rounded-lg bg-card p-4 shadow-sm">
              <h2 className="text-base font-semibold text-foreground">{roleForm.id ? "Cập nhật vai trò" : "Tạo vai trò mới"}</h2>
              <div className="mt-3 space-y-2">
                <Input
                  placeholder="Tên vai trò"
                  aria-label="Tên vai trò"
                  aria-invalid={nameError ? true : undefined}
                  value={roleForm.name}
                  onChange={(e) => {
                    setRoleForm((prev) => ({ ...prev, name: e.target.value }));
                    if (nameError) setNameError(null);
                  }}
                />
                {nameError && (
                  <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                    {nameError}
                  </p>
                )}
                <Input placeholder="Mô tả" aria-label="Mô tả vai trò" value={roleForm.description} onChange={(e) => setRoleForm((prev) => ({ ...prev, description: e.target.value }))} />
                {/* QA9-ADMIN-01: GET /permissions lỗi thì ô chọn quyền không được trống im lặng. Hộp lỗi nằm NGOÀI ô cuộn
                    max-h-32 (128px): đặt trong đó thì nút "Thử lại" rơi xuống dưới đáy ô, phải cuộn ô nhỏ mới thấy. */}
                {permsError && permsData.length === 0 ? (
                  <QueryState isError error={permsErrorDetail} onRetry={() => refetchPerms()} className="rounded border border-border px-3 py-4">
                    {null}
                  </QueryState>
                ) : (
                  <>
                    {/* Q11-STU-01 (guard): refetch /permissions lỗi mà còn danh sách cache thì vẫn giữ ô chọn, kèm notice. */}
                    {permsError && <StaleDataNotice resourceLabel="danh sách quyền" onRetry={() => refetchPerms()} />}
                  {permissionsPending ? (
                    <div role="status" aria-busy="true" className="space-y-2">
                      <span className="sr-only">Đang tải danh sách quyền…</span>
                      <Skeleton className="h-8 w-full" />
                      <Skeleton className="h-8 w-full" />
                      <Skeleton className="h-8 w-full" />
                    </div>
                  ) : (
                    <PermissionMatrix permissions={permsData} selected={roleForm.permissions} onToggle={togglePermission} />
                  )}
                  </>
                )}
                <div className="flex gap-2">
                  <Button type="submit" disabled={updateRole.isPending || createRole.isPending || setRolePermissions.isPending || (!!roleForm.id && editingPermsLoading)}>
                    {roleForm.id ? "Lưu vai trò" : "Tạo vai trò"}
                  </Button>
                  <Button type="button" variant="secondary" onClick={resetRoleForm}>
                    {roleForm.id ? "Huỷ sửa" : "Xoá nội dung đã nhập"}
                  </Button>
                </div>
              </div>
            </form>
          </Can>

          <div className="rounded-lg bg-card p-4 shadow-sm">
            <h2 className="text-base font-semibold text-foreground">
              Người dùng theo vai trò
              {roleUsersPage && !isOrgScopedSystemRole(selectedRole?.name) ? ` — tổng ${roleUsersPage.total}` : ""}
            </h2>
            {selectedRole && isOrgScopedSystemRole(selectedRole.name) ? (
              <p className="mt-2 text-sm text-muted-foreground">
                {ORG_SCOPED_ROLE_HINT}{" "}
                <Link href="/admin/organizations" className="font-medium text-primary-600 hover:underline dark:text-primary-400">
                  Mở Quản lý tổ chức
                </Link>
              </p>
            ) : selectedRole ? (
              <div className="mt-3 space-y-3">
                {usersLoading ? (
                  <p className="text-xs text-muted-foreground">Đang tải…</p>
                ) : usersError ? (
                  <p className="text-xs text-red-600 dark:text-red-400">Không tải được danh sách người dùng.</p>
                ) : roleUsers.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Chưa có người dùng nào được gán vai trò này.</p>
                ) : (
                  <div className="space-y-2">
                    {roleUsers.map((u) => (
                      <div key={u.id} className="rounded border border-border p-2">
                        <p className="text-xs font-medium text-foreground">{memberLabel(u)}</p>
                        {memberEmail(u) && (
                          <p className="break-all text-xs text-muted-foreground">{memberEmail(u)}</p>
                        )}
                        <p className="mt-1 text-xs text-muted-foreground">
                          {USER_STATUS_LABEL[u.status] ?? u.status} · Gán lúc {formatVnDateTime(u.granted_at)}
                        </p>
                        <Can permission={PERMISSIONS.MANAGE_ROLES}>
                          <div className="mt-2">
                            <Button size="sm" variant="destructiveGhost" onClick={() => setConfirmRevoke(u)}>
                              Gỡ vai trò
                            </Button>
                          </div>
                        </Can>
                      </div>
                    ))}
                  </div>
                )}

                <Can permission={PERMISSIONS.MANAGE_ROLES}>
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-foreground">Gán vai trò cho người dùng</p>
                    <PersonPicker
                      queryKey={["admin-role-assign-search", selectedRoleId]}
                      search={searchUsers}
                      onPick={(userId) => assignUser.mutate({ userId, roleId: selectedRoleId! })}
                      isPicking={assignUser.isPending}
                      placeholder="Tìm người dùng theo tên hoặc email"
                      addLabel="Gán vai trò"
                      emptyText="Không tìm thấy người dùng phù hợp."
                      excludeIds={roleUsers.map((u) => u.user_id)}
                    />
                  </div>
                </Can>
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">Chọn một vai trò để quản lý người dùng.</p>
            )}
          </div>
        </div>
      </div>

      {/* Xác nhận xoá role (H-09) */}
      <Dialog open={!!confirmDeleteRole} onOpenChange={(open) => !open && setConfirmDeleteRole(null)}>
        <DialogContent>
          <DialogTitle>Xoá vai trò &quot;{confirmDeleteRole?.name}&quot;?</DialogTitle>
          <DialogDescription>
            Hành động này không thể hoàn tác. Toàn bộ người dùng đang được gán vai trò này sẽ mất liên kết.
          </DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDeleteRole(null)}>
              Huỷ
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (confirmDeleteRole) removeRole(confirmDeleteRole.id);
                setConfirmDeleteRole(null);
              }}
            >
              Xoá vai trò
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Xác nhận gỡ vai trò khỏi user (H-09) */}
      <Dialog open={!!confirmRevoke} onOpenChange={(open) => !open && setConfirmRevoke(null)}>
        <DialogContent>
          <DialogTitle>Gỡ vai trò khỏi người dùng này?</DialogTitle>
          <DialogDescription className="break-all">
            {confirmRevoke ? memberLabel(confirmRevoke) : ""}. Hành động này không thể hoàn tác.
          </DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmRevoke(null)}>
              Huỷ
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (confirmRevoke && selectedRoleId) {
                  revokeUser.mutate({ userId: confirmRevoke.user_id, roleId: selectedRoleId });
                }
                setConfirmRevoke(null);
              }}
            >
              Gỡ vai trò
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
