"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { QueryState } from "@/components/common/query-state";
import { OrgBranchCard } from "@/components/org/org-branch-card";
import { OrgBranchFormDialog } from "@/components/org/org-branch-form-dialog";
import { OrgRoomFormDialog } from "@/components/org/org-room-form-dialog";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useDeleteOrgBranch, useDeleteOrgRoom, useOrgBranches } from "@/hooks/queries/use-org-branches";
import { useActiveOrgId } from "@/hooks/queries/use-org-area";
import { useOrgHeldPermissions } from "@/hooks/queries/use-org-held-permissions";
import type { OrgBranch, OrgRoom } from "@/services/org-facility.service";

/** Hộp thoại đang mở: thêm/sửa chi nhánh, thêm/sửa phòng, hoặc xác nhận xoá. */
type Dialog =
  | { kind: "branch"; branch?: OrgBranch }
  | { kind: "room"; branchId: string; room?: OrgRoom }
  | { kind: "delete-branch"; branch: OrgBranch }
  | { kind: "delete-room"; room: OrgRoom };

/**
 * Chi nhánh và phòng học của tổ chức đang chọn (ORG-1.6): cây chi nhánh -> phòng. Xem cần một trong ORG_BRANCHES_MANAGE /
 * ORG_CLASSES_VIEW / ORG_CLASSES_MANAGE / ORG_SCHEDULE_MANAGE; thêm, sửa, xoá cần ORG_BRANCHES_MANAGE (backend tự kiểm).
 */
export default function OrgBranchesPage() {
  const orgId = useActiveOrgId();
  const canManage = useOrgHeldPermissions(orgId).has("ORG_BRANCHES_MANAGE");
  const { data, isLoading, isError, error, refetch } = useOrgBranches(orgId);
  const deleteBranch = useDeleteOrgBranch(orgId);
  const deleteRoom = useDeleteOrgRoom(orgId);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);
  const branches = data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-xl font-semibold">Chi nhánh &amp; phòng học{data ? ` (${branches.length})` : ""}</h2>
        {canManage && (
          <Button type="button" onClick={() => setDialog({ kind: "branch" })} className="min-h-[44px] gap-1 sm:min-h-0">
            <Plus className="h-4 w-4" aria-hidden="true" /> Thêm chi nhánh
          </Button>
        )}
      </div>

      <QueryState
        hasData={data !== undefined}
        isLoading={isLoading}
        isError={isError}
        error={error}
        onRetry={() => refetch()}
        isEmpty={branches.length === 0}
        emptyTitle="Tổ chức chưa có chi nhánh nào"
        emptyDescription={canManage ? "Thêm chi nhánh rồi thêm các phòng học để xếp lớp và lịch học." : "Người quản lý tổ chức sẽ thêm chi nhánh và phòng học."}
      >
        <div className="space-y-3">
          {branches.map((branch) => (
            <OrgBranchCard
              key={branch.id}
              branch={branch}
              canManage={canManage}
              onEditBranch={(b) => setDialog({ kind: "branch", branch: b })}
              onDeleteBranch={(b) => setDialog({ kind: "delete-branch", branch: b })}
              onAddRoom={(b) => setDialog({ kind: "room", branchId: b.id })}
              onEditRoom={(room) => setDialog({ kind: "room", branchId: room.branch_id, room })}
              onDeleteRoom={(room) => setDialog({ kind: "delete-room", room })}
            />
          ))}
        </div>
      </QueryState>

      {dialog?.kind === "branch" && (
        <OrgBranchFormDialog key={dialog.branch?.id ?? "new"} orgId={orgId} branch={dialog.branch} open onOpenChange={(o) => !o && close()} />
      )}
      {dialog?.kind === "room" && (
        <OrgRoomFormDialog key={dialog.room?.id ?? "new"} orgId={orgId} branchId={dialog.branchId} room={dialog.room} open onOpenChange={(o) => !o && close()} />
      )}
      <ConfirmDialog
        open={dialog?.kind === "delete-branch"}
        onOpenChange={(o) => !o && close()}
        title="Xoá chi nhánh?"
        description={
          dialog?.kind === "delete-branch"
            ? `Chi nhánh "${dialog.branch.name}" sẽ bị xoá. Chi nhánh còn phòng học thì chưa xoá được: hãy xoá các phòng trước, hoặc chọn Ngừng hoạt động.`
            : undefined
        }
        confirmLabel="Xoá chi nhánh"
        destructive
        pending={deleteBranch.isPending}
        onConfirm={() => dialog?.kind === "delete-branch" && deleteBranch.mutate(dialog.branch.id, { onSettled: close })}
      />
      <ConfirmDialog
        open={dialog?.kind === "delete-room"}
        onOpenChange={(o) => !o && close()}
        title="Xoá phòng học?"
        description={
          dialog?.kind === "delete-room"
            ? `Phòng "${dialog.room.name}" sẽ bị xoá. Phòng đang được lớp hoặc buổi học sử dụng thì chưa xoá được: hãy chọn Ngừng hoạt động.`
            : undefined
        }
        confirmLabel="Xoá phòng"
        destructive
        pending={deleteRoom.isPending}
        onConfirm={() => dialog?.kind === "delete-room" && deleteRoom.mutate(dialog.room.id, { onSettled: close })}
      />
    </div>
  );
}

