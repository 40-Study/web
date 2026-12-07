"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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

/** Nút thu hồi có hỏi lại. Thu hồi có hiệu lực ngay ở lời gọi kế tiếp của AI. */
export function McpRevokeButton({
  title,
  description,
  confirmLabel,
  triggerLabel,
  pending,
  onConfirm,
  variant = "ghost",
}: {
  title: string;
  description: string;
  confirmLabel: string;
  triggerLabel: string;
  pending: boolean;
  onConfirm: () => void;
  variant?: "ghost" | "outline";
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" variant={variant} size="sm" disabled={pending} className="gap-1.5 rounded-lg text-destructive hover:text-destructive">
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {triggerLabel}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Huỷ</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
