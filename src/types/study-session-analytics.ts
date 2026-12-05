/** Kiểu dữ liệu quiz can thiệp 2 phút và analytics sau buổi (`/api/study-assist/intervention/*`, `/session-analytics`). */

export interface StudyQuizQuestion {
  id: string;
  question: string;
  options: string[];
  concept_tag: string;
  source_start: number;
  source_end: number;
}

/** Gói quiz do server phát. Không bao giờ chứa đáp án đúng trước khi nộp. */
export interface StudyQuizSet {
  id: string;
  issued_at: string;
  deadline: string;
  window_start: number;
  window_end: number;
  questions: StudyQuizQuestion[];
}

export interface StudyQuizAnswer {
  question_id: string;
  choice: number | null;
}

export interface StudyQuizResult {
  question_id: string;
  choice: number | null;
  correct_answer: number;
  is_correct: boolean;
  explanation: string;
  concept_tag: string;
  source_start: number;
  source_end: number;
}

export interface StudyQuizSubmitResponse {
  correct: number;
  total: number;
  timed_out: boolean;
  results: StudyQuizResult[];
}

export type StudyFocusState = "focused" | "drifting" | "distracted";
export type StudyCameraMode = "on" | "off";
export type StudyCalibrationQuality = "none" | "initial" | "quiz_calibrated";

export interface AttentionBin {
  bin_start_sec: number;
  on_tab_seconds: number;
  /** null khi bin không có camera. */
  gaze_aligned_seconds: number | null;
  taking_notes_seconds: number;
  look_away_seconds: number;
  face_absent_seconds: number;
  drowsy_seconds: number;
  interaction_count: number;
  focus_score: number;
  state: StudyFocusState;
  camera_mode: StudyCameraMode;
  calibration_quality: StudyCalibrationQuality;
}

export interface QuizIntervention {
  id: string;
  trigger_sec: number;
  reason: string;
  issued_at: string;
  correct: number;
  total: number;
  response_seconds: number;
  timed_out: boolean;
  post_quiz_recovery_score: number | null;
  weak_concepts: string[];
  questions: StudyQuizResult[];
}

export interface StudyChapter {
  index: number;
  start: number;
  end: number;
  title: string;
  key_points: string[];
  student_qas: { question: string; answer: string; ts: number }[];
  concepts: string[];
}

export interface SessionAnalyticsKpis {
  focus_score: number;
  on_tab_pct: number;
  /** null khi học viên không bật camera. */
  gaze_aligned_pct: number | null;
  quiz_correct: number;
  quiz_total: number;
  /** null khi chưa có quiz can thiệp nào để so sánh. */
  recovery_rate: number | null;
}

export interface SessionAnalytics {
  kpis: SessionAnalyticsKpis;
  attention_bins: AttentionBin[];
  quiz_interventions: QuizIntervention[];
  chapters: StudyChapter[];
}
