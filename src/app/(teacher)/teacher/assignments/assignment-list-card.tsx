import { Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { sanitizeHtml } from "@/lib/sanitize-html";
import type { AssignmentResponseDTO } from "@/services/assignment.service";
import { AssignmentListItem } from "./assignment-list-item";
import { TYPE_LABEL } from "./assignment-type-options";

interface Props {
  hasTarget: boolean;
  classWide: boolean;
  assignments: AssignmentResponseDTO[];
  loading: boolean;
  isError: boolean;
  selectedId: string;
  onSelect: (id: string) => void;
  onTogglePublish: (a: AssignmentResponseDTO) => void;
  onDelete: (a: AssignmentResponseDTO) => void;
  togglePending: boolean;
  deletePending: boolean;
}

/** Bài tập của đích đang chọn: một buổi, hoặc bài không gắn buổi của cả lớp. */
export function AssignmentListCard(props: Props) {
  const { hasTarget, assignments, loading, isError } = props;
  const selected = assignments.find((a) => a.id === props.selectedId);
  const muted = "rounded-lg border border-dashed p-4 text-sm text-muted-foreground";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          {props.classWide ? "Bài tập không gắn buổi của lớp" : "Danh sách bài tập theo buổi học"} ({assignments.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {!hasTarget && <p className={muted}>Chọn một buổi học ở phía trên để xem bài tập.</p>}

        {hasTarget && loading && (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        )}

        {hasTarget && isError && (
          <p className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-600 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400">
            Không tải được danh sách bài tập. Vui lòng thử lại.
          </p>
        )}

        {hasTarget &&
          !loading &&
          assignments.map((assignment) => (
            <AssignmentListItem
              key={assignment.id}
              assignment={assignment}
              typeLabel={TYPE_LABEL[assignment.type] ?? assignment.type}
              selected={assignment.id === props.selectedId}
              onSelect={() => props.onSelect(assignment.id)}
              onTogglePublish={() => props.onTogglePublish(assignment)}
              onDelete={() => props.onDelete(assignment)}
              togglePending={props.togglePending}
              deletePending={props.deletePending}
            />
          ))}

        {hasTarget && !loading && !isError && assignments.length === 0 && (
          <p className={muted}>
            {props.classWide ? "Lớp này chưa có bài tập không gắn buổi." : "Buổi học này chưa có bài tập."} Hãy tạo bài tập
            đầu tiên ở form phía trên.
          </p>
        )}

        {selected && (
          <div className="rounded-lg border bg-muted/50 p-4">
            <p className="text-sm font-medium">Chi tiết nhanh: {selected.title}</p>
            <div
              className="prose prose-sm mt-2 max-w-none text-sm text-muted-foreground"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(selected.description) }}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
