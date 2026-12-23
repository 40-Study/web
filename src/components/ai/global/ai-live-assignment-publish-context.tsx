"use client";

import { createContext, useContext } from "react";

export interface PublishedLiveAssignment {
  assignmentId: string;
  title: string;
}

/**
 * Nơi nhúng thẻ "Giao bài tập" (phòng live) đăng ký việc cần làm sau khi giao thành công: báo cho học sinh trong phòng
 * và làm mới bảng bài tập. Không có provider (trợ lý chung) thì thẻ vẫn giao được, chỉ không có bước báo phòng.
 */
const LiveAssignmentPublishContext = createContext<((published: PublishedLiveAssignment) => void) | null>(null);

export const LiveAssignmentPublishProvider = LiveAssignmentPublishContext.Provider;
export const useLiveAssignmentPublished = () => useContext(LiveAssignmentPublishContext);
