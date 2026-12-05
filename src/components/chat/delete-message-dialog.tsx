"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/** Xác nhận xoá tin: xoá không hoàn tác được nên không xoá thẳng khi bấm menu. */
export function DeleteMessageDialog({
  open,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent aria-label="Xoá tin nhắn" className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-base">Xoá tin nhắn này?</AlertDialogTitle>
          <AlertDialogDescription>Tin nhắn sẽ biến mất với mọi người trong cuộc trò chuyện.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Huỷ</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Xoá</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
