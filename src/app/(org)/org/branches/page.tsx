"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { DoorOpen, Lock, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { QueryState } from "@/components/common/query-state";
import { OrgPageDenied, OrgPageGate } from "@/components/org/org-page-gate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useDeleteOrgBranch, useDeleteOrgRoom, useOrgBranches, useOrgRooms } from "@/hooks/queries/use-org-branches";
import { useOrgPageAccess } from "@/hooks/queries/use-org-permissions";
import { useOrgFeeLocked } from "@/hooks/queries/use-platform-fee";
import { ApiError } from "@/lib/errors";
import type { OrgPermission } from "@/lib/org-permissions";
import { ORG_PLACE_FEE_LOCKED_MESSAGE, describePlaceError, isFeeExpiredError, roomLabel } from "@/lib/org-rooms";
import { cn } from "@/lib/utils";
import type { OrgBranch, OrgRoom } from "@/services/org-branch.service";
import { BranchDialog, RoomDialog } from "./_components/place-dialogs";

/** Đọc chi nhánh/phòng: cùng tập quyền với GET /branches, /rooms (backend §3d). */
const READ_PERMS: readonly OrgPermission[] = ["ORG_BRANCHES_MANAGE", "ORG_CLASSES_VIEW", "ORG_CLASSES_MANAGE", "ORG_SCHEDULE_MANAGE"];
const WRITE_PERMS: readonly OrgPermission[] = ["ORG_BRANCHES_MANAGE"];

/**
 * Chi nhánh và phòng học của tổ chức đang chọn (GD1 W1d). Một danh sách viền: mỗi chi nhánh một dòng, phòng của nó xếp
 * ngay dưới. Thêm / sửa / xoá cần quyền quản lý chi nhánh (chủ tổ chức luôn có); người chỉ có quyền xem lớp hoặc lịch
 * thì chỉ xem. Tổ chức quá hạn phí sàn: chỉ xem, nút ghi bị khoá kèm lời giải thích.
 */
export default function OrgBranchesPage() {
  const { access, role, perms, can } = useOrgPageAccess(READ_PERMS);
  return (
    <OrgPageGate
      access={access}
      orgId={role.orgId}
      onRetry={perms.refetch}
      noOrgTitle="Hãy chọn tổ chức để xem chi nhánh"
      deniedTitle="Bạn không có quyền xem chi nhánh và phòng học"
      deniedDescription="Trang này cần quyền quản lý chi nhánh, xem lớp học hoặc xếp lịch trong tổ chức đang chọn."
    >
      {/* Đổi tổ chức thì dựng lại từ đầu: hộp đang mở thuộc tổ chức cũ. */}
      <BranchesView key={role.orgId} orgId={role.orgId} canWrite={can(WRITE_PERMS)} onForbidden={perms.refetch} />
    </OrgPageGate>
  );
}

type Editing =
  | { kind: "branch"; branch: OrgBranch | null }
  | { kind: "room"; room: OrgRoom | null; branchId?: string }
  | null;
type Deleting = { kind: "branch"; branch: OrgBranch } | { kind: "room"; room: OrgRoom } | null;

function BranchesView({ orgId, canWrite, onForbidden }: { orgId: string; canWrite: boolean; onForbidden: () => void }) {
  const branches = useOrgBranches(orgId);
  const rooms = useOrgRooms(orgId);
  const deleteBranch = useDeleteOrgBranch(orgId);
  const deleteRoom = useDeleteOrgRoom(orgId);
  const feeLockedFromStatus = useOrgFeeLocked();
  const [feeLockedByServer, setFeeLockedByServer] = useState(false);
  const feeLocked = feeLockedFromStatus || feeLockedByServer;
  const [editing, setEditing] = useState<Editing>(null);
  const [deleting, setDeleting] = useState<Deleting>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const feeHintId = useId();

  const forbidden = [branches.error, rooms.error].some(
    (e) => e instanceof ApiError && e.status === 403 && e.code !== "PLATFORM_FEE_EXPIRED"
  );
  // Mất quyền giữa chừng (vai bị đổi): tải lại tập quyền để menu và cổng trang khớp với backend.
  useEffect(() => {
    if (forbidden) onForbidden();
  }, [forbidden, onForbidden]);

  const roomsByBranch = useMemo(() => {
    const map = new Map<string, OrgRoom[]>();
    for (const r of rooms.data ?? []) map.set(r.branch_id, [...(map.get(r.branch_id) ?? []), r]);
    return map;
  }, [rooms.data]);
  const branchList = branches.data ?? [];

  if (forbidden) {
    return (
      <OrgPageDenied
        title="Bạn không có quyền xem chi nhánh và phòng học"
        description="Vai trò hiện tại không còn quyền này trong tổ chức đang chọn."
      />
    );
  }

  const focusHeading = () => setTimeout(() => headingRef.current?.focus(), 0);
  // Nút ghi khi tổ chức quá hạn phí sàn: vẫn nhận focus (aria-disabled) để trình đọc màn hình đọc được lý do.
  const writeProps = (onClick: () => void) => ({
    onClick: () => {
      if (!feeLocked) onClick();
    },
    "aria-disabled": feeLocked || undefined,
    "aria-describedby": feeLocked ? feeHintId : undefined,
  });

  const confirmDelete = () => {
    if (!deleting) return;
    const done = (message: string) => {
      toast.success(message);
      setDeleting(null);
      focusHeading();
    };
    const fail = (error: unknown) => {
      if (isFeeExpiredError(error)) setFeeLockedByServer(true);
      toast.error(describePlaceError(error, "Chưa xoá được. Hãy thử lại.").message);
      setDeleting(null);
      focusHeading();
    };
    if (deleting.kind === "branch")
      deleteBranch.mutate(deleting.branch.id, { onSuccess: () => done("Đã xoá chi nhánh"), onError: fail });
    else deleteRoom.mutate(deleting.room.id, { onSuccess: () => done("Đã xoá phòng học"), onError: fail });
  };

  const loadError = branches.error ?? rooms.error;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 ref={headingRef} tabIndex={-1} className="font-heading text-xl font-semibold outline-none">
            Chi nhánh &amp; phòng học{branches.data ? ` (${branchList.length})` : ""}
          </h2>
          <p className="text-sm text-muted-foreground">
            Phòng học gắn vào lớp và buổi học để lịch tổng phát hiện trùng phòng.
          </p>
        </div>
        {canWrite && (
          <Button type="button" {...writeProps(() => setEditing({ kind: "branch", branch: null }))}>
            <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
            Thêm chi nhánh
          </Button>
        )}
      </div>

      {canWrite && feeLocked && (
        <p id={feeHintId} role="status" className="flex items-start gap-2 text-sm text-amber-700 dark:text-amber-400">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {ORG_PLACE_FEE_LOCKED_MESSAGE}
        </p>
      )}
      {!canWrite && (
        <p className="text-sm text-muted-foreground">
          Bạn đang xem ở chế độ chỉ đọc. Thêm, sửa, xoá chi nhánh và phòng cần quyền quản lý chi nhánh của tổ chức.
        </p>
      )}

      <QueryState
        hasData={branches.data !== undefined && rooms.data !== undefined}
        isLoading={branches.isLoading || rooms.isLoading}
        isError={branches.isError || rooms.isError}
        error={loadError ? new Error(describePlaceError(loadError, "Không tải được chi nhánh và phòng học.").message) : null}
        onRetry={() => Promise.all([branches.refetch(), rooms.refetch()])}
        isEmpty={branchList.length === 0}
        emptyTitle="Chưa có chi nhánh nào"
        emptyDescription={
          canWrite ? "Thêm chi nhánh đầu tiên rồi thêm phòng học vào chi nhánh đó." : "Tổ chức chưa khai báo chi nhánh và phòng học."
        }
      >
        <ul aria-label="Danh sách chi nhánh" className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {branchList.map((branch) => {
            const branchRooms = roomsByBranch.get(branch.id) ?? [];
            const headingId = `branch-${branch.id}`;
            return (
              <li key={branch.id} aria-labelledby={headingId}>
                <div className="flex flex-wrap items-start gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <h3 id={headingId} className="flex flex-wrap items-center gap-2 font-medium text-foreground">
                      <span className="break-words">{branch.name}</span>
                      {branch.status === "inactive" && <Badge variant="outline">Ngưng hoạt động</Badge>}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      {branch.address && (
                        <span className="mr-2 inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {branch.address}
                        </span>
                      )}
                      {branch.room_count} phòng
                    </p>
                  </div>
                  {canWrite && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={`Thêm phòng vào ${branch.name}`}
                        {...writeProps(() => setEditing({ kind: "room", room: null, branchId: branch.id }))}
                      >
                        <Plus className="mr-1 h-4 w-4" aria-hidden="true" /> Thêm phòng
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Sửa chi nhánh ${branch.name}`}
                        {...writeProps(() => setEditing({ kind: "branch", branch }))}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Xoá chi nhánh ${branch.name}`}
                        {...writeProps(() => setDeleting({ kind: "branch", branch }))}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  )}
                </div>
                {branchRooms.length === 0 ? (
                  <p className="px-4 pb-4 pl-10 text-sm text-muted-foreground">Chưa có phòng nào.</p>
                ) : (
                  <ul aria-label={`Phòng của ${branch.name}`} className="divide-y divide-border border-t border-border bg-muted/30">
                    {branchRooms.map((room) => (
                      <li key={room.id} className="flex flex-wrap items-center gap-3 py-2 pl-10 pr-4">
                        <DoorOpen className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className={cn("min-w-0 flex-1 break-words text-sm", room.status === "inactive" && "text-muted-foreground")}>
                          {roomLabel(room)}
                          {room.status === "inactive" && " · ngưng hoạt động"}
                        </span>
                        {canWrite && (
                          <span className="flex gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={`Sửa phòng ${room.name}`}
                              {...writeProps(() => setEditing({ kind: "room", room }))}
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={`Xoá phòng ${room.name}`}
                              {...writeProps(() => setDeleting({ kind: "room", room }))}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </QueryState>

      {editing?.kind === "branch" && (
        <BranchDialog
          orgId={orgId}
          branch={editing.branch}
          onClose={() => setEditing(null)}
          onFeeLocked={() => setFeeLockedByServer(true)}
        />
      )}
      {editing?.kind === "room" && (
        <RoomDialog
          orgId={orgId}
          room={editing.room}
          branches={branchList}
          defaultBranchId={editing.branchId}
          onClose={() => setEditing(null)}
          onFeeLocked={() => setFeeLockedByServer(true)}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => {
          if (!open && !deleteBranch.isPending && !deleteRoom.isPending) setDeleting(null);
        }}
        title={deleting?.kind === "branch" ? "Xoá chi nhánh?" : "Xoá phòng học?"}
        description={
          deleting?.kind === "branch"
            ? `Chi nhánh "${deleting.branch.name}" sẽ bị xoá. Chỉ xoá được khi chi nhánh không còn phòng nào.`
            : deleting?.kind === "room"
              ? `Phòng "${deleting.room.name}" (${deleting.room.branch_name}) sẽ bị xoá. Phòng đang là phòng của lớp hoặc có buổi học sắp tới thì không xoá được.`
              : undefined
        }
        confirmLabel="Xoá"
        destructive
        pending={deleteBranch.isPending || deleteRoom.isPending}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
