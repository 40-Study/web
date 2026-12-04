"use client";

import { Building, DoorOpen, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { OrgBranch, OrgRoom } from "@/services/org-facility.service";

interface OrgBranchCardProps {
  branch: OrgBranch;
  /** Có ORG_BRANCHES_MANAGE: hiện nút thêm / sửa / xoá. */
  canManage: boolean;
  onEditBranch: (branch: OrgBranch) => void;
  onDeleteBranch: (branch: OrgBranch) => void;
  onAddRoom: (branch: OrgBranch) => void;
  onEditRoom: (room: OrgRoom) => void;
  onDeleteRoom: (room: OrgRoom) => void;
}

/** Một chi nhánh và các phòng học của nó. */
export function OrgBranchCard({ branch, canManage, onEditBranch, onDeleteBranch, onAddRoom, onEditRoom, onDeleteRoom }: OrgBranchCardProps) {
  return (
    <section className="rounded-2xl border border-border bg-card" aria-label={`Chi nhánh ${branch.name}`}>
      <header className="flex flex-wrap items-start gap-3 p-4">
        <Building className="mt-1 h-5 w-5 shrink-0 text-primary-600 dark:text-primary-400" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 className="flex flex-wrap items-center gap-2 font-medium">
            {branch.name}
            {!branch.is_active && <Badge variant="secondary">Ngừng hoạt động</Badge>}
          </h3>
          {branch.address && <p className="text-sm text-muted-foreground">{branch.address}</p>}
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" className="min-h-[44px] gap-1 sm:min-h-0" onClick={() => onAddRoom(branch)} disabled={!branch.is_active}>
              <Plus className="h-4 w-4" aria-hidden="true" /> Thêm phòng
            </Button>
            <Button type="button" size="icon" variant="ghost" aria-label={`Sửa chi nhánh ${branch.name}`} onClick={() => onEditBranch(branch)}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button type="button" size="icon" variant="ghost" aria-label={`Xoá chi nhánh ${branch.name}`} onClick={() => onDeleteBranch(branch)}>
              <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
            </Button>
          </div>
        )}
      </header>
      {branch.rooms.length === 0 ? (
        <p className="border-t border-border px-4 py-3 text-sm text-muted-foreground">Chi nhánh chưa có phòng học.</p>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {branch.rooms.map((room) => (
            <li key={room.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <DoorOpen className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{room.name}</span>
              {room.capacity ? <span className="text-sm text-muted-foreground">{room.capacity} chỗ</span> : null}
              {!room.is_active && <Badge variant="secondary">Ngừng hoạt động</Badge>}
              {canManage && (
                <div className="flex gap-1">
                  <Button type="button" size="icon" variant="ghost" aria-label={`Sửa phòng ${room.name}`} onClick={() => onEditRoom(room)}>
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button type="button" size="icon" variant="ghost" aria-label={`Xoá phòng ${room.name}`} onClick={() => onDeleteRoom(room)}>
                    <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
