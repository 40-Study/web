"use client";
import {
  KIND_META,
  artifactSummary,
  contextLessons,
} from "@/lib/open-design/project";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAuthStore } from "@/stores/auth.store";
import { normalizeRole } from "@/lib/routes";
import {
  INVALID_ARTIFACT_COPY,
  MESSAGE_TEXT_MAX,
  activeArtifact,
  artifactSchema,
  backupUnreadableProjects,
  clearUnreadableBackups,
  fitReply,
  loadProjects,
  readUnreadableBackups,
  unreadableBackupKeys,
  newProject,
  saveProjects,
  selectedProjectStorageKey,
  type DesignProject,
  type OutputKind,
  type SaveTarget,
  type SourceDocument,
  type TeachingArtifact,
  type ThinkingStep,
} from "@/lib/open-design/project";
import { applyThinkingEvent, finalizeThinking } from "@/lib/open-design/thinking";
import { useAiStudioSocket } from "@/hooks/use-ai-studio-socket";
import {
  BUILTIN_SKILLS,
  loadCustomSkills,
  saveCustomSkills,
  type TeachingSkill,
} from "@/lib/open-design/skills";
import { buildTeachingHTML, downloadFile, exportPowerPoint } from "@/lib/open-design/preview";
import { openDesignService } from "@/services/open-design.service";
import { useSuppressAiAssistant } from "@/components/ai/global/ai-assistant-suppression";
import { StudioComposer } from "./studio-composer";
import { SkillsDialog } from "./skills-dialog";
import { ArtifactPane } from "./artifact-pane";
import { LessonPickerDialog, type PickedLesson } from "./lesson-picker";
import { LessonContextChips, LessonPickButton } from "./lesson-context-chips";
import { StudioConversation } from "./studio-conversation";
import { StudioHistoryDrawer } from "./studio-history-drawer";
import { StudioHistoryPanel } from "./studio-history-panel";
import { useStudioHistoryCollapsed } from "./use-studio-history-collapsed";
import { useIsDesktop } from "@/hooks/use-media-query";
import { StudioHome } from "./studio-home";
import { StudioResultPanel } from "./studio-result-panel";
import { StudioToolbar } from "./studio-toolbar";
import { SaveToLessonConfirmDialog, type SaveDestination } from "./save-to-lesson-confirm-dialog";

type Run = { id: string; controller: AbortController; cancelled: boolean };
type Confirmation =
  | { type: "new"; kind: OutputKind }
  | { type: "switch"; id: string }
  | { type: "restore"; id: string }
  | { type: "delete" }
  | null;
const UNREADABLE_BACKED_UP_NOTICE =
  "Không đọc được bản lưu cũ. Bản gốc đã được sao lưu trên trình duyệt và không bị ghi đè.";
const DELETE_BACKUPS_CONFIRM =
  "Xoá bản sao lưu? Hãy tải bản sao lưu trước nếu cần. Sau khi xoá không thể khôi phục.";
const UNREADABLE_NOT_BACKED_UP_NOTICE =
  "Không đọc được bản lưu cũ và chưa sao lưu được, nên chưa lưu thay đổi mới vào trình duyệt để giữ bản cũ. Hãy tải kết quả trước khi đóng trang.";

export function OpenDesignWorkspace({
  topBarActions,
  banner,
}: {
  /** Hành động bên phải thanh trên (khi trang không có Header chung). */
  topBarActions?: ReactNode;
  /** Banner toàn cục (vd. hạn phí sàn) đặt ngay dưới thanh trên, rộng bằng vùng chính. */
  banner?: ReactNode;
} = {}) {
  const { user, activeRole, sessionStatus } = useAuthStore();
  const userID = user?.id;
  // AI Studio đã là bề mặt AI; nút trợ lý nổi chỉ đè lên thumbnail và ghi chú.
  useSuppressAiAssistant(true);
  const isAdmin = normalizeRole(activeRole) === "SYSTEM_ADMIN";
  const [projects, setProjects] = useState<DesignProject[]>([]);
  const projectsRef = useRef<DesignProject[]>([]);
  const [selectedID, setSelectedID] = useState<string | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [draft, setDraft] = useState<TeachingArtifact | null>(null);
  const [dirty, setDirty] = useState(false);
  const [docs, setDocs] = useState<SourceDocument[]>([]);
  const [prompt, setPrompt] = useState("");
  const [count, setCount] = useState(8);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [storageWarning, setStorageWarning] = useState("");
  // Thông báo về bản lưu cũ không đọc được; giữ lại sau các lần ghi thành công để người dùng vẫn thấy nó.
  const unreadableNotice = useRef("");
  // Khi bản sao lưu của dữ liệu không đọc được thất bại, không ghi khoá chính để tránh xoá bản gốc.
  const writesBlocked = useRef(false);
  // Khoá chính đang không đọc được (lần đọc gần nhất lỗi và chưa có lần lưu thành công).
  const [mainUnreadable, setMainUnreadable] = useState(false);
  const [hasBackup, setHasBackup] = useState(false);
  const [tab, setTab] = useState<"preview" | "edit">("preview");
  const [slideIndex, setSlideIndex] = useState(0);
  const [quizKey, setQuizKey] = useState(0);
  const [confirmation, setConfirmation] = useState<Confirmation>(null);
  const runRef = useRef<Run | null>(null);
  const uploadRef = useRef<AbortController | null>(null);
  const [customSkills, setCustomSkills] = useState<TeachingSkill[]>([]);
  // Mặc định không gắn skill: hỏi đáp tự do, AI tự suy ra loại học liệu khi giáo viên bảo soạn.
  const [selectedSkillID, setSelectedSkillID] = useState<string | null>(null);
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const desktop = useIsDesktop();
  const history = useStudioHistoryCollapsed();
  // Panel kết quả: tự mở khi AI tạo xong bản nháp, đóng được bằng X, mở lại từ thẻ trong hội thoại.
  const [panelOpen, setPanelOpen] = useState(false);
  // Đóng panel thì trả tiêu điểm bàn phím về nơi đã mở nó (thẻ trong hội thoại) hoặc nút "Kết quả" trên thanh công cụ.
  const resultOpener = useRef<HTMLElement | null>(null);
  const [restoreFocus, setRestoreFocus] = useState(false);
  const openResultPanel = () => {
    resultOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPanelOpen(true);
    setTab("preview");
  };
  const closeResultPanel = () => {
    setPanelOpen(false);
    setRestoreFocus(true);
  };
  useEffect(() => {
    if (panelOpen || !restoreFocus) return;
    setRestoreFocus(false);
    const opener = resultOpener.current;
    resultOpener.current = null;
    const target = opener?.isConnected ? opener : document.querySelector<HTMLElement>("[data-studio-result-trigger]");
    target?.focus();
  }, [panelOpen, restoreFocus]);
  const [liveSteps, setLiveSteps] = useState<ThinkingStep[]>([]);
  const liveStepsRef = useRef<ThinkingStep[]>([]);
  const [runStartedAt, setRunStartedAt] = useState<number | undefined>();
  const [picker, setPicker] = useState<"context" | "save" | null>(null);
  const [saving, setSaving] = useState(false);
  // Đích lưu đang chờ giáo viên xác nhận; chỉ hộp xác nhận mới gọi saveToLesson.
  const [pendingSave, setPendingSave] = useState<SaveDestination | null>(null);
  const [saveError, setSaveError] = useState("");
  useAiStudioSocket((event) => {
    if (!runRef.current || runRef.current.id !== event.run_id) return;
    liveStepsRef.current = applyThinkingEvent(liveStepsRef.current, event);
    setLiveSteps(liveStepsRef.current);
  });
  const project = loadedFor === userID ? (projects.find((p) => p.id === selectedID) ?? null) : null;
  const kind = project?.kind ?? "slides";
  const theme = project?.theme ?? "blue";
  const locked = busy || uploading;
  const selectedSkill =
    [...BUILTIN_SKILLS, ...customSkills].find((skill) => skill.id === selectedSkillID) ?? null;
  // Bản nháp đã qua schema (bỏ dòng trống đang gõ dở); đây là bản được gửi cho AI và lưu vào bài giảng.
  const checkedDraft = draft ? artifactSchema.safeParse(draft) : null;
  const cleanDraft = checkedDraft?.success ? checkedDraft.data : null;
  const validDraft = !!cleanDraft;
  const status = useQuery({
    queryKey: ["teaching-tools-status", userID],
    queryFn: ({ signal }) => openDesignService.status(signal),
    // Giáo viên và quản trị viên hệ thống đều dùng AI Studio (quản trị viên ở /admin/ai).
    enabled:
      !!userID &&
      ["TEACHER", "SYSTEM_ADMIN"].includes(normalizeRole(activeRole) ?? "") &&
      sessionStatus === "authenticated",
    staleTime: Infinity,
    retry: false,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  useEffect(() => {
    if (!userID) return;
    // Trạng thái cảnh báo thuộc về một người dùng; không mang sang người dùng đăng nhập sau trong cùng phiên.
    unreadableNotice.current = "";
    writesBlocked.current = false;
    setMainUnreadable(false);
    setStorageWarning("");
    let initial: DesignProject[] = [];
    try {
      initial = loadProjects(userID);
    } catch {
      // Sao lưu trước: lần ghi đầu tiên sau đó sẽ ghi đè khoá chính, nên bản gốc phải nằm ở khoá khác trước.
      setMainUnreadable(true);
      const backedUp = backupUnreadableProjects(userID);
      writesBlocked.current = !backedUp;
      unreadableNotice.current = backedUp
        ? UNREADABLE_BACKED_UP_NOTICE
        : UNREADABLE_NOT_BACKED_UP_NOTICE;
      setStorageWarning(unreadableNotice.current);
    }
    setHasBackup(unreadableBackupKeys(userID).length > 0);
    if (!initial.length) initial = [newProject()];
    projectsRef.current = initial;
    setProjects(initial);
    let selected = initial[0];
    try {
      const selectedID = localStorage.getItem(selectedProjectStorageKey(userID));
      selected = initial.find((project) => project.id === selectedID) ?? selected;
    } catch {
      /* The drafts remain usable if browser storage is unavailable. */
    }
    setSelectedID(selected.id);
    setDraft(activeArtifact(selected));
    setLoadedFor(userID);
    setSelectedSkillID(selected.skillID ?? null);
    setCount(selected.kind === "quiz" ? 5 : 8);
    setDirty(false);
    setDocs(selected.documents);
    setBusy(false);
    try {
      setCustomSkills(loadCustomSkills(userID));
    } catch {
      setStorageWarning("Không đọc được skills cá nhân đã lưu.");
    }
    return () => {
      uploadRef.current?.abort();
      const run = runRef.current;
      if (run) {
        run.cancelled = true;
        void fetch("/api/open-design/cancel", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ request_id: run.id }),
          keepalive: true,
        }).catch(() => {});
        run.controller.abort();
        runRef.current = null;
      }
    };
  }, [userID]);

  useEffect(() => {
    if (!userID || loadedFor !== userID || !selectedID) return;
    try {
      localStorage.setItem(selectedProjectStorageKey(userID), selectedID);
    } catch {
      setStorageWarning("Chưa lưu được hội thoại đang mở trên trình duyệt.");
    }
  }, [userID, loadedFor, selectedID]);

  function persist(next: DesignProject[]) {
    if (!userID) return;
    if (writesBlocked.current) {
      setStorageWarning(UNREADABLE_NOT_BACKED_UP_NOTICE);
    } else {
      try {
        saveProjects(userID, next);
        setMainUnreadable(false);
        setStorageWarning(unreadableNotice.current);
      } catch {
        setStorageWarning("Chưa lưu được trên trình duyệt. Hãy tải kết quả trước khi đóng trang.");
      }
    }
    projectsRef.current = next;
    setProjects(next);
  }
  function downloadBackups() {
    if (!userID) return;
    const entries = readUnreadableBackups(userID, mainUnreadable);
    const blob = new Blob([JSON.stringify(entries, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ban-sao-luu-du-an-${new Date().toLocaleDateString("sv-SE")}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function deleteBackups() {
    if (!userID || !window.confirm(DELETE_BACKUPS_CONFIRM)) return;
    clearUnreadableBackups(userID);
    unreadableNotice.current = "";
    if (!mainUnreadable) {
      // Không có bản lưu nào đang thiếu sao lưu: xoá xong là xong.
      setHasBackup(false);
      writesBlocked.current = false;
      setStorageWarning("Đã xoá bản sao lưu.");
      return;
    }
    // Bản lưu hiện không đọc được: sao lưu lại trước khi cho phép lần lưu tiếp theo ghi đè nó.
    const backedUp = backupUnreadableProjects(userID);
    writesBlocked.current = !backedUp;
    unreadableNotice.current = backedUp
      ? UNREADABLE_BACKED_UP_NOTICE
      : UNREADABLE_NOT_BACKED_UP_NOTICE;
    setStorageWarning(unreadableNotice.current);
    setHasBackup(unreadableBackupKeys(userID).length > 0);
  }
  function selectProject(next: DesignProject) {
    setSelectedID(next.id);
    setDraft(activeArtifact(next));
    setDirty(false);
    setDocs(next.documents);
    setPrompt("");
    setError("");
    setNotice("");
    setSlideIndex(0);
    setQuizKey((k) => k + 1);
    setTab("preview");
    setCount(next.kind === "quiz" ? 5 : 8);
    setSelectedSkillID(next.skillID ?? null);
    setSidebarOpen(false);
    setPanelOpen(false);
    liveStepsRef.current = [];
    setLiveSteps([]);
  }
  function create(kind: OutputKind) {
    if (locked) return;
    if (projectsRef.current.length >= 8) {
      setError("Đã có 8 bản lưu. Hãy xuất rồi xoá một bản lưu trước khi tạo thêm.");
      return;
    }
    const next = newProject(kind);
    persist([next, ...projectsRef.current]);
    selectProject(next);
  }
  function chooseSkill(skill: TeachingSkill) {
    if (locked || !project) return;
    const current = projectsRef.current.find((p) => p.id === project.id) ?? project;
    persist(
      projectsRef.current.map((p) =>
        p.id === project.id ? { ...current, kind: skill.output, skillID: skill.id } : p
      )
    );
    setSelectedSkillID(skill.id);
    setCount(skill.output === "quiz" ? 5 : 8);
    setSkillsOpen(false);
  }
  function removeSkill() {
    if (locked || !project) return;
    const current = projectsRef.current.find((p) => p.id === project.id) ?? project;
    persist(projectsRef.current.map((p) => (p.id === project.id ? { ...current, skillID: undefined } : p)));
    setSelectedSkillID(null);
  }
  function saveSkill(skill: TeachingSkill) {
    if (!userID) return;
    const next = [...customSkills, skill];
    try {
      saveCustomSkills(userID, next);
      setCustomSkills(next);
      chooseSkill(skill);
    } catch {
      setError("Không lưu được skill. Kiểm tra bộ nhớ trình duyệt.");
    }
  }
  function deleteSkill(id: string) {
    if (!userID) return;
    const next = customSkills.filter((s) => s.id !== id);
    try {
      saveCustomSkills(userID, next);
      setCustomSkills(next);
      if (selectedSkillID === id) setSelectedSkillID(null);
    } catch {
      setError("Không xoá được skill trên trình duyệt.");
    }
  }
  function saveVersion(
    artifact: TeachingArtifact,
    label: string,
    reply?: string,
    extra?: { steps?: ThinkingStep[]; durationMs?: number; saveTarget?: SaveTarget }
  ) {
    if (!project) return;
    const checked = artifactSchema.safeParse(artifact);
    if (!checked.success) throw new Error(INVALID_ARTIFACT_COPY);
    const parsed = checked.data;
    const version = {
      id: crypto.randomUUID(),
      artifact: parsed,
      prompt: label.slice(0, 6000),
      createdAt: new Date().toISOString(),
    };
    const current = projectsRef.current.find((p) => p.id === project.id) ?? project;
    const next = {
      ...current,
      messages: reply
        ? [
            ...current.messages,
            {
              id: crypto.randomUUID(),
              role: "assistant" as const,
              text: reply.slice(0, MESSAGE_TEXT_MAX),
              files: [],
              skills: [],
              hasArtifact: true,
              ...extra,
            },
          ].slice(-80)
        : current.messages,
      title: parsed.title,
      kind: parsed.kind,
      versions: [...current.versions, version].slice(-10),
      activeVersion: version.id,
    };
    persist(projectsRef.current.map((p) => (p.id === next.id ? next : p)));
    setDraft(parsed);
    setDirty(false);
    setQuizKey((k) => k + 1);
  }
  function saveEdits() {
    if (!draft) return;
    const parsed = artifactSchema.safeParse(draft);
    if (!parsed.success) {
      setError(
        "Kiểm tra lại: tiêu đề/nội dung không được rỗng; mỗi câu cần 4 lựa chọn khác nhau, một đáp án đúng và giải thích."
      );
      return;
    }
    saveVersion(parsed.data, "Chỉnh sửa của giáo viên");
    setError("");
    setNotice("Đã lưu phiên bản chỉnh sửa.");
  }

  async function upload(files: File[]) {
    if (locked || uploadRef.current || !files.length) return;
    setError("");
    setNotice("");
    if (docs.length + files.length > 3) {
      setError("Tối đa 3 tài liệu cho mỗi yêu cầu.");
      return;
    }
    const unique = files.filter(
      (f, i) => files.findIndex((v) => v.name === f.name && v.size === f.size) === i
    );
    if (
      unique.some(
        (f) => f.size > 3 * 1024 * 1024 || !f.size || !/^.+\.(pdf|docx|pptx|txt|md)$/i.test(f.name)
      )
    ) {
      setError("Chọn PDF, DOCX, PPTX, TXT hoặc MD, mỗi file tối đa 3 MB.");
      return;
    }
    if (unique.some((f) => docs.some((d) => d.name === f.name))) {
      setError("Tài liệu này đã được đính kèm. Hãy gỡ bản cũ nếu muốn thay thế.");
      return;
    }
    const controller = new AbortController();
    uploadRef.current = controller;
    setUploading(true);
    let next = [...docs];
    try {
      for (const file of unique) {
        const parsed = await openDesignService.document(file, controller.signal);
        if (controller.signal.aborted) return;
        if (next.reduce((n, d) => n + d.text.length, 0) + parsed.text.length > 60000)
          throw new Error("Tổng nội dung tài liệu vượt 60.000 ký tự. Hãy chia nhỏ tài liệu.");
        next = [...next, { ...parsed, id: crypto.randomUUID() }];
        setDocs(next);
        persist(
          projectsRef.current.map((p) => (p.id === selectedID ? { ...p, documents: next } : p))
        );
      }
      setNotice("Đã đọc tài liệu. Nội dung sẽ được gửi tới ForteX AI khi bạn bấm tạo.");
    } catch (failure) {
      if (!controller.signal.aborted)
        setError(failure instanceof Error ? failure.message : "Không đọc được tài liệu.");
    } finally {
      if (uploadRef.current === controller) {
        uploadRef.current = null;
        setUploading(false);
      }
    }
  }
  async function generate() {
    if (!project || locked || runRef.current || !prompt.trim() || !status.data?.configured) return;
    if (draft && !validDraft) {
      setError("Hãy hoàn thiện các nội dung đang sửa trước khi gửi AI.");
      return;
    }
    // Số lượng chỉ có nghĩa với slide và trắc nghiệm; các loại khác gửi số mặc định và máy chủ bỏ qua.
    const counted = selectedSkill?.output === "slides" || selectedSkill?.output === "quiz";
    const requested = counted
      ? prompt.match(
          selectedSkill?.output === "slides"
            ? /(\d+)\s*slides?(?!\p{L})/iu
            : /(\d+)\s*câu(?:\s*hỏi)?(?!\p{L})/iu
        )
      : null;
    const requestedCount = requested ? Number(requested[1]) : counted ? count : 1;
    if (
      !Number.isInteger(requestedCount) ||
      requestedCount < 1 ||
      requestedCount > (selectedSkill?.output === "slides" ? 20 : 30)
    ) {
      setError("Mỗi lượt tạo tối đa 20 slide hoặc 30 câu hỏi. Hãy giảm số lượng trong yêu cầu.");
      return;
    }
    if (counted) setCount(requestedCount);
    liveStepsRef.current = [];
    setLiveSteps([]);
    setRunStartedAt(Date.now());
    const run: Run = {
      id: crypto.randomUUID(),
      controller: new AbortController(),
      cancelled: false,
    };
    runRef.current = run;
    setBusy(true);
    setError("");
    setNotice("");
    const currentProject = projectsRef.current.find((p) => p.id === project.id) ?? project;
    const submitted = prompt.trim();
    const previousMessage = currentProject.messages.at(-1);
    const retryingSamePrompt =
      previousMessage?.role === "user" &&
      previousMessage.text === submitted &&
      JSON.stringify(previousMessage.files) === JSON.stringify(docs.map((d) => d.name)) &&
      JSON.stringify(previousMessage.skills) === JSON.stringify(selectedSkill ? [selectedSkill.name] : []);
    const history = retryingSamePrompt
      ? currentProject.messages.slice(0, -1)
      : currentProject.messages;
    persist(
      projectsRef.current.map((p) =>
        p.id === project.id
          ? {
              ...p,
              messages: retryingSamePrompt
                ? p.messages
                : [
                    ...p.messages,
                    {
                      id: crypto.randomUUID(),
                      role: "user" as const,
                      text: submitted,
                      files: docs.map((d) => d.name),
                      skills: selectedSkill ? [selectedSkill.name] : [],
                    },
                  ].slice(-80),
            }
          : p
      )
    );
    try {
      const result = await openDesignService.generate(
        {
          request_id: run.id,
          // Có skill: loại, số lượng và hướng dẫn của skill. Không skill: bỏ trống để AI tự suy ra từ yêu cầu.
          ...(selectedSkill
            ? {
                output: selectedSkill.output,
                skills: [{ name: selectedSkill.name, instructions: selectedSkill.instructions }],
                count: requestedCount,
              }
            : {}),
          history: history.slice(-10).map((m) => ({ role: m.role, content: m.text })),
          prompt: prompt.trim(),
          documents: docs.map(({ name, text }) => ({ name, text })),
          ...(cleanDraft ? { current: cleanDraft } : {}),
          ...(contextLessons(currentProject).length
            ? { lesson_ids: contextLessons(currentProject).map((l) => l.id) }
            : {}),
        },
        run.controller.signal
      );
      if (run.cancelled || runRef.current !== run) return;
      const finalizedSteps = finalizeThinking(liveStepsRef.current, result.steps, result.thinking);
      if (!result.artifact) {
        const latest = projectsRef.current.find((p) => p.id === project.id) ?? project;
        const replyText = result.message.trim().slice(0, MESSAGE_TEXT_MAX);
        const nextTitle =
          latest.messages.filter((m) => m.role === "assistant").length === 0 && !draft
            ? submitted.slice(0, 80) || latest.title
            : latest.title;
        persist(
          projectsRef.current.map((p) =>
            p.id === project.id
              ? {
                  ...latest,
                  title: nextTitle,
                  messages: [
                    ...latest.messages,
                    {
                      id: crypto.randomUUID(),
                      role: "assistant" as const,
                      text: replyText,
                      files: [],
                      skills: [],
                      hasArtifact: false,
                      steps: finalizedSteps,
                      durationMs: result.durationMs,
                    },
                  ].slice(-80),
                }
              : p
          )
        );
        setPrompt("");
        setNotice("");
        return;
      }
      const made = result.artifact;
      const summary =
        made.kind === "slides"
          ? `Đã tạo ${made.slides.length} slide. Bạn có thể trình chiếu, chỉnh sửa, tải PowerPoint hoặc lưu vào bài giảng.`
          : made.kind === "quiz"
            ? `Đã tạo ${made.questions.length} câu hỏi, kèm đáp án đúng và giải thích. Mở Preview để làm thử, Chỉnh sửa để đổi đáp án, hoặc lưu vào bài giảng.`
            : `Đã soạn ${KIND_META[made.kind].label.toLocaleLowerCase("vi")} (${artifactSummary(made)}). Hãy xem trước, chỉnh sửa hoặc nhờ AI sửa tiếp; nội dung chỉ vào bài giảng khi bạn bấm lưu và xác nhận.`;
      // Thẻ kết quả đã nói điều đã tạo; dòng tóm tắt chỉ thay khi AI không trả lời bằng chữ.
      saveVersion(result.artifact, submitted, fitReply(result.message, summary), {
        steps: finalizedSteps,
        durationMs: result.durationMs,
        saveTarget: result.saveTarget,
      });
      setPanelOpen(true);
      setPrompt("");
      setSlideIndex(0);
      setTab("preview");
      setNotice("");
    } catch (failure) {
      if (!run.cancelled && runRef.current === run)
        setError(
          failure instanceof Error
            ? failure.message
            : "Không thể tạo nội dung. Bản trước được giữ nguyên."
        );
    } finally {
      if (runRef.current === run && !run.cancelled) {
        runRef.current = null;
        setBusy(false);
      }
    }
  }
  async function cancel() {
    const run = runRef.current;
    if (!run || run.cancelled) return;
    run.cancelled = true;
    run.controller.abort();
    setNotice("Đang huỷ yêu cầu…");
    try {
      const result = await openDesignService.cancel(run.id);
      setNotice(
        result.cancelled
          ? "Đã huỷ. Bản nháp trước được giữ nguyên."
          : "Đã dừng chờ kết quả. Yêu cầu chưa bắt đầu hoặc đã kết thúc trên máy chủ."
      );
    } catch {
      setError("Đã dừng chờ nhưng chưa xác nhận huỷ trên máy chủ. Vui lòng đợi trước khi thử lại.");
    } finally {
      if (runRef.current === run) {
        runRef.current = null;
        setBusy(false);
      }
    }
  }
  function confirm() {
    if (!confirmation || !project) return;
    const action = confirmation;
    setConfirmation(null);
    if (action.type === "new") create(action.kind);
    else if (action.type === "switch") {
      const target = projects.find((p) => p.id === action.id);
      if (target) selectProject(target);
    } else if (action.type === "delete") {
      const remaining = projectsRef.current.filter((p) => p.id !== project.id);
      const next = remaining.length ? remaining : [newProject(kind)];
      persist(next);
      selectProject(next[0]);
      setNotice("Đã xoá bản lưu trên trình duyệt.");
    } else {
      const restored = project.versions.find((v) => v.id === action.id)?.artifact;
      const nextKind = restored?.kind ?? project.kind;
      // Skill đang gắn khác loại với phiên bản khôi phục thì gỡ ra để AI không bị ép sai loại.
      const dropSkill = !!selectedSkill && selectedSkill.output !== nextKind;
      const next = {
        ...project,
        activeVersion: action.id,
        kind: nextKind,
        ...(dropSkill ? { skillID: undefined } : {}),
      };
      persist(projectsRef.current.map((p) => (p.id === next.id ? next : p)));
      setDraft(activeArtifact(next));
      setDirty(false);
      setSlideIndex(0);
      setQuizKey((k) => k + 1);
      setNotice("Đã khôi phục phiên bản đã chọn.");
      if (dropSkill) setSelectedSkillID(null);
    }
  }
  async function downloadPptx() {
    if (!draft || draft.kind !== "slides" || !validDraft || exporting) return;
    setExporting(true);
    try {
      await exportPowerPoint(draft, theme);
    } catch {
      setError("Không xuất được PowerPoint. Bạn có thể tải HTML hoặc thử lại.");
    } finally {
      setExporting(false);
    }
  }
  function setLessonContext(lessons: Pick<PickedLesson, "id" | "title" | "course_title">[]) {
    if (!project) return;
    const current = projectsRef.current.find((p) => p.id === project.id) ?? project;
    persist(
      projectsRef.current.map((p) =>
        p.id === project.id
          ? {
              ...current,
              lesson: null,
              lessons: lessons.map(({ id, title, course_title }) => ({ id, title, course_title })),
            }
          : p
      )
    );
    setPicker(null);
  }
  async function saveToLesson(lessonID: string) {
    if (!project || !draft || saving) return;
    if (!cleanDraft) {
      setPendingSave(null);
      setError("Bản nháp chưa hợp lệ. Hãy hoàn thiện chỉnh sửa trước khi lưu vào bài giảng.");
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      const result = await openDesignService.save(lessonID, cleanDraft);
      const current = projectsRef.current.find((p) => p.id === project.id) ?? project;
      const lastAssistant = current.messages.map((m) => m.role).lastIndexOf("assistant");
      persist(
        projectsRef.current.map((p) =>
          p.id === project.id
            ? {
                ...current,
                messages: current.messages.map((m, i) =>
                  i === lastAssistant
                    ? {
                        ...m,
                        saved: {
                          lesson_id: result.lesson_id,
                          lesson_title: result.lesson_title,
                          course_id: result.course_id,
                          course_title: result.course_title,
                          kind: result.kind,
                          saved_at: new Date().toISOString(),
                          version_id: current.activeVersion ?? undefined,
                        },
                      }
                    : m
                ),
              }
            : p
        )
      );
      setPicker(null);
      setPendingSave(null);
      toast.success("Đã lưu vào bài giảng", {
        description: `${result.course_title} › ${result.lesson_title}`,
        // Trang sửa khoá học thuộc khu giảng viên, quản trị viên không vào được.
        ...(isAdmin
          ? {}
          : {
              action: {
                label: "Mở khoá học",
                onClick: () => window.open(`/teacher/courses/${result.course_id}/edit`, "_self"),
              },
            }),
      });
    } catch (failure) {
      // Lỗi hiện ngay trong hộp xác nhận đang mở, không để hộp đứng im như chưa có gì xảy ra.
      setSaveError(
        failure instanceof Error && failure.message
          ? failure.message
          : "Không lưu được vào bài giảng. Vui lòng thử lại."
      );
    } finally {
      setSaving(false);
    }
  }
  const lastAssistantIndex = project
    ? project.messages.map((m) => m.role).lastIndexOf("assistant")
    : -1;
  const selectedLessons = contextLessons(project);
  const soleLesson = selectedLessons.length === 1 ? selectedLessons[0] : undefined;
  const latestTarget: SaveTarget | undefined =
    (lastAssistantIndex >= 0 ? project?.messages[lastAssistantIndex].saveTarget : undefined) ??
    (soleLesson
      ? {
          lesson_id: soleLesson.id,
          lesson_title: soleLesson.title,
          course_id: "",
          course_title: soleLesson.course_title,
          section_title: "",
          reason: "Bài giảng đang gắn làm bối cảnh",
        }
      : undefined);
  function htmlDownload() {
    if (draft && (draft.kind === "slides" || draft.kind === "quiz"))
      downloadFile(
        `fortex-${draft.kind}.html`,
        buildTeachingHTML(draft, theme),
        "text/html;charset=utf-8"
      );
  }
  const hasChat = !!project?.messages.length || !!draft || busy;
  const toggleResultPanel = () => (panelOpen ? closeResultPanel() : openResultPanel());
  const newConversation = () => (dirty ? setConfirmation({ type: "new", kind }) : create(kind));
  const composer = (
    <StudioComposer
      prompt={prompt}
      onPrompt={setPrompt}
      documents={docs}
      onRemove={(id) => {
        const next = docs.filter((d) => d.id !== id);
        setDocs(next);
        persist(
          projectsRef.current.map((p) => (p.id === selectedID ? { ...p, documents: next } : p))
        );
      }}
      onUpload={(files) => void upload(files)}
      skill={selectedSkill}
      onSkills={() => setSkillsOpen(true)}
      onRemoveSkill={removeSkill}
      count={count}
      onCount={setCount}
      busy={busy}
      uploading={uploading}
      configured={!!status.data?.configured}
      onSend={() => void generate()}
      onCancel={() => void cancel()}
      error={error}
      compact={hasChat}
      isAdmin={isAdmin}
      contextSlot={
        <LessonContextChips
          lessons={selectedLessons}
          disabled={locked || !project}
          onRemove={(id) => setLessonContext(selectedLessons.filter((l) => l.id !== id))}
          onPick={() => setPicker("context")}
        />
      }
      contextAction={
        // Đã gắn bài giảng thì chip là lối mở lại bộ chọn; chưa gắn thì nút biểu tượng sách.
        selectedLessons.length === 0 ? (
          <LessonPickButton count={0} disabled={locked} onPick={() => setPicker("context")} />
        ) : null
      }
    />
  );
  return (
    // Tràn sát mép vùng nội dung của khung (TeacherMain bỏ đệm ở /teacher/ai), cao đúng h-app-main, cuộn bên trong.
    <div className="teaching-tools relative flex h-app-main min-h-[28rem] flex-col lg:min-h-[36rem]">
      {storageWarning && (
        <p
          role="alert"
          className="mx-3 mt-3 shrink-0 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
        >
          {storageWarning}
        </p>
      )}
      {(hasBackup || mainUnreadable) && (
        <div className="mx-3 mt-3 flex shrink-0 flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          <span>
            {hasBackup
              ? "Trình duyệt đang giữ bản sao lưu của bản lưu cũ."
              : "Bản lưu hiện không đọc được và chưa có bản sao lưu."}
          </span>
          <Button type="button" variant="link" className="h-auto p-0 text-sm font-medium text-amber-900 underline hover:text-amber-950 dark:text-amber-300 dark:hover:text-amber-200" onClick={downloadBackups}>
            Tải bản sao lưu
          </Button>
          {hasBackup && (
            <Button type="button" variant="link" className="h-auto p-0 text-sm font-medium text-amber-900 underline hover:text-amber-950 dark:text-amber-300 dark:hover:text-amber-200" onClick={deleteBackups}>
              Xoá bản sao lưu
            </Button>
          )}
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        {desktop && (
          <StudioHistoryPanel
            collapsed={history.collapsed}
            animate={history.animate}
            onToggle={history.toggle}
            projects={loadedFor === userID ? projects : []}
            selectedID={selectedID}
            locked={locked}
            canCreate={!!project}
            resultAvailable={!!draft}
            resultOpen={panelOpen}
            onResult={toggleResultPanel}
            onNew={newConversation}
            onSkills={() => setSkillsOpen(true)}
            onSelect={(item) => {
              if (item.id === selectedID) return;
              if (dirty) setConfirmation({ type: "switch", id: item.id });
              else selectProject(item);
            }}
            onDelete={() => setConfirmation({ type: "delete" })}
          />
        )}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <StudioToolbar
          configured={!!status.data?.configured}
          locked={locked}
          canCreate={!!project}
          showResult={!!draft && !panelOpen}
          onShowResult={openResultPanel}
          historyOpen={sidebarOpen}
          onHistory={() => setSidebarOpen(!sidebarOpen)}
          onNew={newConversation}
          onSkills={() => setSkillsOpen(true)}
          actions={topBarActions}
        />
        {banner && <div className="shrink-0 px-3 sm:px-4">{banner}</div>}
        {!hasChat ? (
          <StudioHome
            composer={composer}
            configured={!!status.data?.configured}
            checking={status.isPending || status.isFetching}
            statusError={status.isError}
            isAdmin={isAdmin}
            locked={locked}
            selectedSkillID={selectedSkill?.id ?? null}
            onRecheck={() => void status.refetch()}
            onChooseSkill={(id) => {
              const skill = BUILTIN_SKILLS.find((s) => s.id === id);
              if (skill) chooseSkill(skill);
            }}
            onSkills={() => setSkillsOpen(true)}
            onStarter={(starter) => {
              chooseSkill(starter === "slides" ? BUILTIN_SKILLS[0] : BUILTIN_SKILLS[1]);
              setPrompt(
                starter === "slides"
                  ? "Tạo slide từ tài liệu đính kèm, trình bày theo từng ý chính, có ví dụ và câu hỏi thảo luận."
                  : "Tạo bài trắc nghiệm từ tài liệu đính kèm. Mỗi câu có 4 lựa chọn, 1 đáp án đúng và giải thích rõ ràng."
              );
            }}
          />
        ) : (
          <div className="flex min-h-0 flex-1">
            <div className="min-w-0 flex-1">
              <StudioConversation
                messages={project?.messages ?? []}
                draft={draft}
                busy={busy}
                liveSteps={liveSteps}
                runStartedAt={runStartedAt}
                documentCount={docs.length}
                lessonCount={selectedLessons.length}
                notice={notice}
                composer={composer}
                panelOpen={panelOpen && !!draft}
                onOpenResult={openResultPanel}
              />
            </div>
            <StudioResultPanel open={panelOpen && !!draft && !!project} onClose={closeResultPanel} userID={userID}>
              {draft && project && (
                <ArtifactPane
                  project={project}
                  draft={draft}
                  dirty={dirty}
                  busy={locked}
                  exporting={exporting}
                  valid={validDraft}
                  slideIndex={slideIndex}
                  onSlideIndex={setSlideIndex}
                  tab={tab}
                  onTab={setTab}
                  onClose={closeResultPanel}
                  onChange={(artifact) => {
                    setDraft(artifact);
                    setDirty(true);
                    setQuizKey((k) => k + 1);
                  }}
                  onSave={saveEdits}
                  onRestore={(id) => setConfirmation({ type: "restore", id })}
                  onTheme={(theme) =>
                    persist(
                      projectsRef.current.map((p) => (p.id === project.id ? { ...p, theme } : p))
                    )
                  }
                  onSaveToLesson={() => setPicker("save")}
                  saving={saving}
                  onPowerPoint={() => void downloadPptx()}
                  onHTML={htmlDownload}
                  onJSON={() =>
                    downloadFile(
                      `fortex-${draft.kind}.json`,
                      JSON.stringify(draft, null, 2),
                      "application/json"
                    )
                  }
                  quizKey={quizKey}
                />
              )}
            </StudioResultPanel>
          </div>
        )}
        </div>
      </div>
      <StudioHistoryDrawer
        open={sidebarOpen && !desktop}
        onClose={() => setSidebarOpen(false)}
        projects={loadedFor === userID ? projects : []}
        selectedID={selectedID}
        locked={locked}
        canCreate={!!project}
        resultAvailable={!!draft}
        resultOpen={panelOpen}
        onResult={() => {
          setSidebarOpen(false);
          openResultPanel();
        }}
        onNew={() => {
          setSidebarOpen(false);
          newConversation();
        }}
        onSkills={() => {
          setSidebarOpen(false);
          setSkillsOpen(true);
        }}
        onSelect={(item) => {
          if (item.id === selectedID) setSidebarOpen(false);
          else if (dirty) setConfirmation({ type: "switch", id: item.id });
          else selectProject(item);
        }}
        onDelete={() => setConfirmation({ type: "delete" })}
      />
      <LessonPickerDialog
        open={picker !== null}
        onOpenChange={(open) => !open && setPicker(null)}
        title={picker === "save" ? "Lưu vào bài giảng" : "Gắn bài giảng làm bối cảnh"}
        description={
          picker === "save"
            ? `Bản nháp sẽ được lưu thành ${draft ? KIND_META[draft.kind].savedAs : "nội dung"} trong bài giảng bạn chọn, sau khi bạn xác nhận ở bước kế tiếp. Học viên thấy ngay nếu khoá học đã xuất bản.`
            : "Chọn tối đa 10 bài giảng từ các khoá học. AI đọc mô tả, bài đọc, quiz, bài tập và lời thoại video (khi video có phụ đề) của các bài này, cùng buổi live đã dạy và tình hình lớp của khoá học."
        }
        confirmLabel={picker === "save" ? "Chọn bài này" : "Gắn bài giảng"}
        initialLessonId={picker === "save" ? latestTarget?.lesson_id : undefined}
        hint={picker === "save" && latestTarget?.reason ? `Gợi ý của AI: ${latestTarget.lesson_title} · ${latestTarget.reason}` : undefined}
        multiple={picker === "context"}
        lockReviewCourses={picker === "save"}
        initialLessonIds={selectedLessons.map((l) => l.id)}
        onConfirmMany={setLessonContext}
        busy={saving}
        onConfirm={(lesson) => {
          if (picker !== "save") return setLessonContext([lesson]);
          setPicker(null);
          setSaveError("");
          setPendingSave({
            lessonID: lesson.id,
            lessonTitle: lesson.title,
            courseTitle: lesson.course_title,
          });
        }}
      />
      <SaveToLessonConfirmDialog
        artifact={cleanDraft}
        destination={pendingSave}
        saving={saving}
        error={saveError}
        onCancel={() => {
          setPendingSave(null);
          setSaveError("");
        }}
        onConfirm={(destination) => void saveToLesson(destination.lessonID)}
      />
      <SkillsDialog
        open={skillsOpen}
        onOpenChange={setSkillsOpen}
        skills={customSkills}
        selected={selectedSkill?.id}
        onSelect={chooseSkill}
        onSave={saveSkill}
        onDelete={deleteSkill}
      />
      <Dialog
        open={!!confirmation}
        onOpenChange={(open) => {
          if (!open) setConfirmation(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogTitle>
            {confirmation?.type === "delete"
              ? "Xoá hội thoại?"
              : confirmation?.type === "restore"
                ? "Khôi phục phiên bản?"
                : "Rời bản đang chỉnh sửa?"}
          </DialogTitle>
          <DialogDescription>
            {confirmation?.type === "delete"
              ? "Hội thoại và kết quả đã lưu sẽ bị xoá trên trình duyệt này. Hãy tải kết quả trước nếu bạn cần giữ lại."
              : "Chỉnh sửa chưa lưu sẽ bị bỏ. Các phiên bản đã lưu vẫn được giữ để quay lại."}
          </DialogDescription>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirmation(null)}>
              Huỷ
            </Button>
            <Button
              variant={confirmation?.type === "delete" ? "destructive" : "default"}
              onClick={confirm}
            >
              {confirmation?.type === "delete"
                ? "Xoá hội thoại"
                : confirmation?.type === "restore"
                  ? "Khôi phục"
                  : "Tiếp tục"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
