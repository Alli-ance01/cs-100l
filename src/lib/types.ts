export type RepRole = "lead_rep" | "assistant_rep";

export interface RepProfile {
  uid: string;
  name: string;
  email: string;
  role: RepRole;
  active: boolean;
  createdAt: string;
}

export interface Course {
  id: string;
  code: string;
  title: string;
  units: number;
  isElective: boolean;
  lecturer: string;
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

export interface ScheduleSlot {
  id: string;
  dayOfWeek: number; // 1 = Mon ... 6 = Sat
  startTime: string; // "HH:MM" 24h WAT
  endTime: string; // "HH:MM" 24h WAT
  courseId: string;
  type: SessionType;
  defaultVenueId: string;
  lecturer: string;
  active: boolean;
}

export type OverrideStatus =
  | "normal"
  | "venue_changed"
  | "cancelled"
  | "delayed"
  | "lecturer_in_class";

export interface DayOverride {
  id: string; // `${date}_${slotId}`
  date: string; // YYYY-MM-DD in Africa/Lagos
  slotId: string;
  courseId: string;
  status: OverrideStatus;
  newVenueId?: string;
  customVenueName?: string;
  newStartTime?: string;
  newEndTime?: string;
  reason?: string;
  updatedByUid: string;
  updatedByName: string;
  updatedByRole: RepRole;
  updatedAt: string; // ISO string
}

export type ImpromptuKind = "class" | "test" | "tutorial";

export interface ImpromptuSession {
  id: string;
  date: string; // YYYY-MM-DD in Africa/Lagos
  courseId: string;
  title: string;
  kind: ImpromptuKind;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  venueId?: string;
  customVenueName?: string;
  note?: string;
  updatedByUid: string;
  updatedByName: string;
  updatedByRole: RepRole;
  updatedAt: string;
}

export type AlertType =
  | "venue_changed"
  | "cancelled"
  | "delayed"
  | "lecturer_in_class"
  | "impromptu"
  | "reverted"
  | "general";

export interface AlertItem {
  id: string;
  date: string;
  courseId?: string;
  courseCode?: string;
  type: AlertType;
  headline: string;
  details: string;
  venueName?: string;
  venueLandmark?: string;
  mapsUrl?: string;
  whatsappText: string;
  createdByUid: string;
  createdByName: string;
  createdByRole: RepRole;
  createdAt: string;
  pushSentCount: number;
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
  updatedByName?: string;
  updatedByRole?: RepRole;
  updatedAt?: string;
}

export interface PushSubscriptionRecord {
  id: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  courseIds: string[] | null;
  updatedAt: string;
}
