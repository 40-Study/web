"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Plus, ShieldOff } from "lucide-react";
import { QueryState } from "@/components/common/query-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useActiveOrgId } from "@/hooks/queries/use-org-area";
import { useOrgPermissions, type OrgAreaAccess } from "@/hooks/queries/use-org-permissions";
import {
  useDeleteOrgRole,
  useOrgRolePermissions,
  useOrgRoles,
} from "@/hooks/queries/use-org-roles";
import { useAuthStore } from "@/stores/auth.store";
import type { OrgRoleListItem } from "@/services/role.service";
import {
  OrgRoleEditorDialog,
  type CatalogState,
  type EditableOrgRole,
} from "./_components/org-role-editor-dialog";
import {
  CATALOG_MISSING_MESSAGE,
  ORG_PERMISSION_NAMES,
  OWNER_ROLE_NOTE,
  describeOrgRoleError,
  isDefaultOrgRole,
  isOrgOwnerRole,
  orgRoleDisplayName,
} from "./_lib/org-roles";

type EditorState =
  | { kind: "create" }
  | { kind: "edit"; role: EditableOrgRole; initialError?: string; initialSelected?: string[] }
  | null;

/**
 * Vai trò của tổ chức (GD0 W0c): xem, tạo vai tự đặt, sửa quyền, đổi tên/xoá vai tự đặt. Vai mặc định (ORG_ADMIN, giáo
 * vụ, ...) sửa được quyền nhưng không đổi tên/xoá; vai Chủ tổ chức chỉ xem (backend khoá, 403 ORG_OWNER_ROLE_LOCKED).
 * Cổng trang: cần ORG_ROLES_MANAGE ở tổ chức đang chọn (useOrgPermissions). Phiên đang kiểm, đang tải hay lỗi thì chưa
 * mở (thất bại đóng); vai không gắn tổ chức thì chặn.
 */
export default function OrgRolesPage() {
  const orgId = useActiveOrgId();
  const sessionStatus = useAuthStore((s) => s.sessionStatus);
  const perms = useOrgPermissions();
  const access: OrgAreaAccess =
    sessionStatus === "checking"
      ? "loading"
      : perms.status === "ready"
        ? perms.hasAny(["ORG_ROLES_MANAGE"])
          ? "allowed"
          : "denied"
        : perms.status === "none"
          ? "denied"
          : perms.status;

  if (access === "loading") {
    return (
      <div className="space-y-3" role="status">
        <span className="sr-only">Đang kiểm tra quyền</span>
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </div>
    );
  }
  if (access === "error") {
    return (
      <QueryState isError onRetry={perms.refetch}>
        {null}
      </QueryState>
    );
  }
  if (access === "denied") {
    return (
      <EmptyState
        icon={ShieldOff}
        title="Bạn không có quyền quản lý vai trò"
        description="Trang này cần quyền quản lý vai trò trong tổ chức đang chọn."
        action={
          <Button asChild variant="outline">
            <Link href="/org">Về trang tổng quan</Link>
          </Button>
        }
      />
    );
  }
  return <OrgRolesManager orgId={orgId} />;
}

function OrgRolesManager({ orgId }: { orgId: string }) {
  const rolesQuery = useOrgRoles(orgId);
  const roles = useMemo(() => rolesQuery.data ?? [], [rolesQuery.data]);
  const ownerRole = roles.find((r) => isOrgOwnerRole(r.name));

  // Danh mục quyền tổ chức (id + mô tả) = quyền của vai Chủ tổ chức: backend luôn giữ đủ 30 quyền cho vai này, còn
  // GET /permissions chỉ dành cho quản trị hệ thống.
  const catalogQuery = useOrgRolePermissions(ownerRole?.id ?? null);
  // Ô chọn chỉ hiện quyền thuộc các nhóm đã biết (ORG_PERMISSION_GROUPS), không có nhóm "Khác" cho vai tổ chức.
  const catalogItems = useMemo(
    () => (catalogQuery.data ?? []).filter((p) => ORG_PERMISSION_NAMES.has(p.name)),
    [catalogQuery.data]
  );
  const ownerMissing = rolesQuery.isSuccess && !ownerRole;
  const catalogEmpty = catalogQuery.isSuccess && catalogItems.length === 0;
  const catalog: CatalogState = {
    items: catalogItems,
    isLoading: rolesQuery.isLoading || (!!ownerRole && catalogQuery.isLoading),
    isError: rolesQuery.isError || ownerMissing || catalogEmpty || catalogQuery.isError,
    // Thiếu vai Chủ tổ chức hoặc danh mục rỗng: câu tiếng Việt rõ ràng thay vì vòng tải mãi.
    error:
      ownerMissing || catalogEmpty
        ? CATALOG_MISSING_MESSAGE
        : (catalogQuery.error ?? rolesQuery.error ?? undefined),
    // Thiếu vai Chủ tổ chức thì tải lại danh sách vai; còn lại tải lại danh mục.
    refetch: () => (ownerRole ? catalogQuery.refetch() : rolesQuery.refetch()),
  };

  const [editor, setEditor] = useState<EditorState>(null);
  // Giữ vai vừa chọn xoá trong lúc hộp thoại đóng (hiệu ứng đóng không chớp tên rỗng); `deleteOpen` mới quyết định mở.
  const [confirmDelete, setConfirmDelete] = useState<OrgRoleListItem | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deleteRole = useDeleteOrgRole();

  const sorted = useMemo(
    () =>
      [...roles].sort(
        (a, b) => Number(isDefaultOrgRole(b.name)) - Number(isDefaultOrgRole(a.name))
      ),
    [roles]
  );

  const closeDelete = () => {
    if (deleteRole.isPending) return;
    setDeleteOpen(false);
    setDeleteError(null);
  };

  const runDelete = async () => {
    if (!confirmDelete) return;
    try {
      await deleteRole.mutateAsync(confirmDelete.id);
      setDeleteOpen(false);
      setDeleteError(null);
    } catch (error) {
      setDeleteError(describeOrgRoleError(error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold text-foreground">Vai trò trong tổ chức</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Mỗi vai là một bộ quyền. Gán vai cho người ở trang Thành viên.
          </p>
        </div>
        <Button onClick={() => setEditor({ kind: "create" })}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tạo vai trò
        </Button>
      </div>

      <QueryState
        isLoading={rolesQuery.isLoading}
        isError={rolesQuery.isError}
        error={rolesQuery.error}
        hasData={rolesQuery.data !== undefined}
        isEmpty={roles.length === 0}
        emptyTitle="Tổ chức chưa có vai trò nào"
        onRetry={() => rolesQuery.refetch()}
      >
        <ul
          className="divide-y divide-border border-y border-border"
          aria-label="Danh sách vai trò"
        >
          {sorted.map((role) => (
            <OrgRoleRow
              key={role.id}
              role={role}
              onEdit={() =>
                setEditor({
                  kind: "edit",
                  role: { id: role.id, name: role.name, description: role.description },
                })
              }
              onDelete={() => {
                setConfirmDelete(role);
                setDeleteError(null);
                setDeleteOpen(true);
              }}
            />
          ))}
        </ul>
      </QueryState>

      {editor && (
        <OrgRoleEditorDialog
          key={editor.kind === "edit" ? editor.role.id : "create"}
          orgId={orgId}
          role={editor.kind === "edit" ? editor.role : undefined}
          initialError={editor.kind === "edit" ? editor.initialError : undefined}
          initialSelected={editor.kind === "edit" ? editor.initialSelected : undefined}
          catalog={catalog}
          onClose={() => setEditor(null)}
          onCreatedWithError={(role, message, selected) =>
            setEditor({ kind: "edit", role, initialError: message, initialSelected: selected })
          }
        />
      )}

      <Dialog open={deleteOpen} onOpenChange={(open) => !open && closeDelete()}>
        <DialogContent>
          <DialogTitle>
            Xoá vai trò &quot;{confirmDelete ? orgRoleDisplayName(confirmDelete.name) : ""}&quot;?
          </DialogTitle>
          <DialogDescription>
            Vai đang được gán cho thành viên thì chưa xoá được: hãy gỡ vai khỏi họ trước.
          </DialogDescription>
          {deleteError && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {deleteError}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={deleteRole.isPending} onClick={closeDelete}>
              Huỷ
            </Button>
            <Button variant="destructive" disabled={deleteRole.isPending} onClick={runDelete}>
              Xoá vai trò
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function OrgRoleRow({
  role,
  onEdit,
  onDelete,
}: {
  role: OrgRoleListItem;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const isOwner = isOrgOwnerRole(role.name);
  const isDefault = isDefaultOrgRole(role.name);
  const label = orgRoleDisplayName(role.name);
  const active = !role.status || role.status === "active";

  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-medium text-foreground">{label}</h3>
          {isDefault && (
            <span className="font-mono text-xs text-muted-foreground" title="Mã vai">
              {role.name}
            </span>
          )}
          {isDefault && <Badge variant="outline">Mặc định</Badge>}
          <Badge variant={active ? "success" : "secondary"}>
            {active ? "Đang dùng" : "Ngưng dùng"}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">{role.description || "Không có mô tả"}</p>
        {isOwner && <p className="text-sm text-foreground">{OWNER_ROLE_NOTE}.</p>}
      </div>
      <div className="flex shrink-0 gap-2">
        <Button
          size="sm"
          variant="outline"
          aria-label={`${isOwner ? "Xem quyền" : "Sửa"} vai trò ${label}`}
          onClick={onEdit}
        >
          {isOwner ? "Xem quyền" : "Sửa"}
        </Button>
        {!isDefault && (
          <Button
            size="sm"
            variant="destructiveGhost"
            aria-label={`Xoá vai trò ${label}`}
            onClick={onDelete}
          >
            Xoá
          </Button>
        )}
      </div>
    </li>
  );
}
