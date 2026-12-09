import type {
  MyTimesheetMonth,
  TimesheetMonth,
  TimesheetOrganization,
  TimesheetRow,
  TimesheetSession,
} from "@/types/org-timesheet";
import { businessRequest } from "./business-request";

const root = (orgId: string) => `/organizations/${encodeURIComponent(orgId)}/timesheets`;
const monthPath = (orgId: string, month: string) => `${root(orgId)}/${encodeURIComponent(month)}`;
const teacherPath = (orgId: string, month: string, teacherId: string) =>
  `${monthPath(orgId, month)}/teachers/${encodeURIComponent(teacherId)}`;
const myPath = (orgId: string, month: string) => `${root(orgId)}/me/${encodeURIComponent(month)}`;

export const orgTimesheetService = {
  list: (orgId: string, month: string) =>
    businessRequest<TimesheetMonth>({ method: "GET", url: monthPath(orgId, month) }),
  sessions: (orgId: string, month: string, teacherId: string) =>
    businessRequest<{ items: TimesheetSession[] }>({
      method: "GET",
      url: `${teacherPath(orgId, month, teacherId)}/sessions`,
    }),
  generate: (orgId: string, month: string) =>
    businessRequest<TimesheetMonth>({ method: "POST", url: `${monthPath(orgId, month)}/generate` }),
  approve: (orgId: string, month: string, teacherId: string) =>
    businessRequest<TimesheetRow>({
      method: "POST",
      url: `${teacherPath(orgId, month, teacherId)}/approve`,
    }),
  lock: (orgId: string, month: string) =>
    businessRequest<TimesheetMonth>({ method: "POST", url: `${monthPath(orgId, month)}/lock` }),
  mine: (orgId: string, month: string) =>
    businessRequest<MyTimesheetMonth>({ method: "GET", url: myPath(orgId, month) }),
  confirm: (orgId: string, month: string) =>
    businessRequest<TimesheetRow>({ method: "POST", url: `${myPath(orgId, month)}/confirm` }),
  organizations: (month: string) =>
    businessRequest<{ items: TimesheetOrganization[] }>({
      method: "GET",
      url: `/me/timesheet-organizations/${encodeURIComponent(month)}`,
    }),
};
