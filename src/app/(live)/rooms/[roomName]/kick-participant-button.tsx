"use client";

import { UserX } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";

/**
 * Nút "Mời ra khỏi lớp" cho người điều hành, kèm hộp xác nhận: bị mời ra là không vào lại, chat hay vẽ được nữa trong buổi này,
 * nên không thao tác trực tiếp. Kết quả (thành công hay lỗi) do nơi gọi báo qua toast.
 */
export function KickParticipantButton({ name, disabled, onConfirm }: { name: string; disabled?: boolean; onConfirm: () => void }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="ghost" size="icon" disabled={disabled} title="Mời ra khỏi lớp" aria-label={`Mời ${name} ra khỏi lớp`}>
          <UserX size={16} aria-hidden="true" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Mời {name} ra khỏi lớp?</AlertDialogTitle>
          <AlertDialogDescription>
            {name} sẽ bị ngắt khỏi buổi học ngay và không thể vào lại, nhắn tin hay vẽ bảng trong buổi này.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel>Huỷ</AlertDialogCancel>
          <AlertDialogAction className={buttonVariants({ variant: "destructive" })} onClick={onConfirm}>
            Mời ra khỏi lớp
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
