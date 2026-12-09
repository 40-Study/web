export type TimesheetStatus = "draft" | "confirmed" | "approved";

export interface TimesheetRow {
  id?: string;
  organization_id: string;
  teacher_id: string;
  teacher_name: string;
  month: string;
  sessions_count: number;
  substitute_sessions: number;
  taught_minutes: number;
  attendance_sessions: number;
  live_sessions: number;
  live_minutes: number;
  status: TimesheetStatus;
  persisted: boolean;
  confirmed_at?: string | null;
  approved_at?: string | null;
}

export interface TimesheetSession {
  session_id: string;
  class_id: string;
  class_name: string;
  date: string;
  start_time: string;
  end_time: string;
  minutes: number;
  is_substitute: boolean;
  attendance_recorded: boolean;
}

export interface TimesheetMonth {
  month: string;
  locked: boolean;
  locked_at?: string | null;
  fee_locked?: boolean;
  items: TimesheetRow[];
}

export interface MyTimesheetMonth {
  month: string;
  locked: boolean;
  fee_locked?: boolean;
  timesheet: TimesheetRow;
  sessions: TimesheetSession[];
}

export interface TimesheetOrganization {
  id: string;
  name: string;
  fee_locked?: boolean;
}
