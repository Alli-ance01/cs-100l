export interface PlatformConfig {
  multiDepartmentEnabled: boolean;
  brandName: string;
  brandTagline: string;
  defaultCohortId: string;
  allowSharedSetupEdits: boolean;
  showRepContacts?: boolean;
  updatedAt?: string;
}

export interface RepContact {
  id: string;
  cohortId: string;
  name: string;
  roleTitle: string;
  phone?: string;
  email?: string;
  note?: string;
  enabled: boolean;
  order: number;
  createdAt?: string;
}

export interface Faculty {
  id: string;
  name: string;
  shortName: string;
  enabled: boolean;
  order: number;
  createdAt?: string;
}

export interface Department {
  id: string;
  facultyId: string;
  name: string;
  code: string;
  enabled: boolean;
  order: number;
  createdAt?: string;
}

export interface Cohort {
  id: string;
  facultyId: string;
  departmentId: string;
  level: number;
  label: string;
  shortLabel: string;
  curriculumPoolId?: string | null;
  enabled: boolean;
  createdAt?: string;
}

export type AlertScope = "course" | "cohort" | "faculty";

export type RepRole = "lead_rep" | "assistant_rep";

export interface RepPermissions {
  canManageSetup: boolean;
  canSendPush: boolean;
  canManageOpenDesk: boolean;
  canDeleteContent: boolean;
}

export interface RepProfile {
  uid: string;
  name: string;
  email: string;
  role: RepRole;
  title?: string;
  phone?: string;
  bio?: string;
  cohortId?: string;
  facultyId?: string;
  departmentCode?: string;
  cohortLabel?: string;
  isSuperAdmin?: boolean;
  isFacultyAssistant?: boolean;
  permissions?: Partial<RepPermissions>;
  active: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface Course {
  id: string;
  code: string;
  title: string;
  units: number;
  isElective: boolean;
  lecturer: string;
  curriculumPoolId?: string | null;
  cohortIds?: string[];
  active: boolean;
}

export interface Venue {
  id: string;
  name: string;
  shortCode: string;
  building: string;
  landmarkNote: string;
  mapsUrl: string;
}

export type SessionType = "lecture" | "practical" | "tutorial";
export type DeliveryMode = "virtual" | "physical";
export type VirtualPlatform =
  | "zoom"
  | "google_meet"
  | "ui_lms"
  | "telegram"
  | "teams"
  | "other";

export interface ScheduleSlot {
  id: string;
  cohortId?: string;
  dayOfWeek: number; // 1 = Mon ... 6 = Sat
  startTime: string; // "HH:MM" 24h WAT
  endTime: string; // "HH:MM" 24h WAT
  courseId: string;
  type: SessionType;
  defaultVenueId: string;
  deliveryMode?: DeliveryMode;
  platform?: VirtualPlatform;
  meetingUrl?: string;
  meetingCode?: string;
  lecturer: string;
  active: boolean;
}

export type OverrideStatus =
  | "normal"
  | "venue_changed"
  | "virtual_link"
  | "cancelled"
  | "delayed"
  | "lecturer_in_class";

export interface DayOverride {
  id: string; // `${date}_${slotId}`
  cohortId?: string;
  date: string; // YYYY-MM-DD in Africa/Lagos
  slotId: string;
  courseId: string;
  status: OverrideStatus;
  newVenueId?: string;
  customVenueName?: string;
  deliveryMode?: DeliveryMode;
  platform?: VirtualPlatform;
  meetingUrl?: string;
  meetingCode?: string;
  newStartTime?: string;
  newEndTime?: string;
  reason?: string;
  updatedByUid: string;
  updatedByName: string;
  updatedByRole: RepRole;
  updatedByCohortLabel?: string;
  updatedAt: string; // ISO string
}

export type ImpromptuKind = "class" | "test" | "tutorial";

export interface ImpromptuSession {
  id: string;
  cohortId?: string;
  date: string; // YYYY-MM-DD in Africa/Lagos
  courseId: string;
  title: string;
  kind: ImpromptuKind;
  isImpromptu?: boolean;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  deliveryMode?: DeliveryMode;
  platform?: VirtualPlatform;
  meetingUrl?: string;
  meetingCode?: string;
  venueId?: string;
  customVenueName?: string;
  note?: string;
  updatedByUid: string;
  updatedByName: string;
  updatedByRole: RepRole;
  updatedByCohortLabel?: string;
  updatedAt: string;
}

export type AlertType =
  | "venue_changed"
  | "virtual_link"
  | "cancelled"
  | "delayed"
  | "lecturer_in_class"
  | "impromptu"
  | "reverted"
  | "task"
  | "resource"
  | "opendesk"
  | "general";

export interface AlertItem {
  id: string;
  date: string;
  scope?: AlertScope;
  cohortId?: string;
  targetCohortIds?: string[];
  facultyId?: string;
  courseId?: string;
  courseCode?: string;
  type: AlertType;
  headline: string;
  details: string;
  pinned?: boolean;
  linkUrl?: string;
  linkLabel?: string;
  venueName?: string;
  venueLandmark?: string;
  mapsUrl?: string;
  whatsappText: string;
  createdByUid: string;
  createdByName: string;
  createdByRole: RepRole;
  createdByCohortLabel?: string;
  createdAt: string;
  pushSentCount: number;
}

export type TaskKind = "assignment" | "lms_discussion" | "activity" | "quiz";

export interface CourseTask {
  id: string;
  cohortId?: string;
  courseId: string;
  courseCode: string;
  title: string;
  kind: TaskKind;
  dueDate: string; // YYYY-MM-DD in Africa/Lagos
  dueTime: string; // HH:MM
  linkUrl?: string;
  linkLabel?: string;
  instructions: string;
  pinned?: boolean;
  createdByUid: string;
  createdByName: string;
  createdByCohortLabel?: string;
  createdAt: string;
}

export type ResourceCategory =
  | "lecture_note"
  | "textbook"
  | "past_questions"
  | "lab_manual"
  | "video"
  | "other";

export interface CourseResource {
  id: string;
  courseId: string;
  courseCode: string;
  title: string;
  category: ResourceCategory;
  url: string;
  fileSize?: string;
  description?: string;
  pinned?: boolean;
  uploadedByUid: string;
  uploadedByName: string;
  uploadedByCohortLabel?: string;
  createdAt: string;
}

export type OpenDeskCategory =
  | "academics"
  | "lms_portal"
  | "welfare"
  | "suggestion"
  | "urgent";

export type OpenDeskStatus = "new" | "in_review" | "replied" | "resolved";

export interface OpenDeskSubmission {
  id: string;
  cohortId?: string;
  trackingCode: string; // e.g. OD-4829
  category: OpenDeskCategory;
  subject: string;
  message: string;
  isAnonymous: boolean;
  senderName?: string; // Private to Reps only — NEVER published
  status: OpenDeskStatus;
  isPublic: boolean;
  publicDocId?: string;
  repReply?: string;
  repliedByName?: string;
  repliedAt?: string;
  upvotes: number;
  createdAt: string;
}

export interface OpenDeskPublicItem {
  id: string;
  cohortId?: string;
  submissionId: string;
  category: OpenDeskCategory;
  subject: string;
  message: string;
  status: OpenDeskStatus;
  repReply?: string;
  repliedByName?: string;
  repliedAt?: string;
  upvotes: number;
  createdAt: string;
}

export type MergedSessionStatus = OverrideStatus | "impromptu";

export interface MergedClassSession {
  key: string; // slotId or impromptu id
  source: "slot" | "impromptu";
  slotId?: string;
  impromptuId?: string;
  date: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  isElective: boolean;
  sessionType: SessionType | ImpromptuKind;
  deliveryMode: DeliveryMode;
  platform?: VirtualPlatform;
  meetingUrl?: string;
  meetingCode?: string;
  startTime: string;
  endTime: string;
  originalStartTime: string;
  originalEndTime: string;
  status: MergedSessionStatus;
  venue: Venue | null;
  customVenueName?: string;
  originalVenue: Venue | null;
  lecturer: string;
  reason?: string;
  impromptuTitle?: string;
  isImpromptu?: boolean;
  updatedByName?: string;
  updatedByRole?: RepRole;
  updatedByCohortLabel?: string;
  updatedAt?: string;
}

export interface PushSubscriptionRecord {
  id: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  cohortId?: string;
  facultyId?: string;
  courseIds: string[] | null;
  updatedAt: string;
}
