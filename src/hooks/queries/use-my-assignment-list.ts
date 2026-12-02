"use client";

import { useQuery } from "@tanstack/react-query";
import { MY_ASSIGNMENTS_QUERY_KEY, fetchMyAssignments } from "@/lib/fetch-my-assignments";

/** Danh sách "Bài tập của tôi" (một request `/me/assignments`), chung cache với trang /my-assignments. */
export function useMyAssignmentList() {
  return useQuery({ queryKey: MY_ASSIGNMENTS_QUERY_KEY, queryFn: fetchMyAssignments });
}
