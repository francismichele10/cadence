export type PriorityLevel = 'High' | 'Medium';

export type EventType = 'class' | 'exam' | 'assignment' | 'goal' | 'reminder';

export interface DocumentRecord {
  id: number;
  name: string;
  mime_type: string;
  uri: string;
  size_bytes: number;
  raw_summary: string | null;
  extracted_count: number;
  status: 'processing' | 'processed' | 'failed';
  created_at: string;
}

export interface ScheduleEvent {
  id: number;
  title: string;
  course_code: string | null;
  lecturer: string | null;
  event_type: EventType;
  priority: PriorityLevel;
  start_iso: string;
  end_iso: string | null;
  location: string | null;
  is_virtual: number; // 0 | 1 in SQLite
  notes: string | null;
  document_id: number | null;
  notification_id: string | null;
  completed: number; // 0 | 1 in SQLite
  completed_date?: string | null; // YYYY-MM-DD for recurring class completions
  created_at: string;
  updated_at: string;
}

export type MemoryRole = 'user' | 'assistant' | 'system';

export interface MemoryNote {
  id: number;
  role: MemoryRole;
  content: string;
  related_event_id: number | null;
  action_type: string | null;
  created_at: string;
}

export interface NewScheduleEventInput {
  title: string;
  course_code?: string | null;
  lecturer?: string | null;
  event_type: EventType;
  priority: PriorityLevel;
  start_iso: string;
  end_iso?: string | null;
  location?: string | null;
  is_virtual?: boolean;
  notes?: string | null;
  document_id?: number | null;
}

export interface UpdateScheduleEventPatch {
  title?: string;
  course_code?: string | null;
  lecturer?: string | null;
  event_type?: EventType;
  priority?: PriorityLevel;
  start_iso?: string;
  end_iso?: string | null;
  location?: string | null;
  is_virtual?: boolean;
  notes?: string | null;
  completed?: boolean;
  completed_date?: string | null;
}

export interface DayStripItem {
  date: Date;
  isoDate: string; // YYYY-MM-DD in local time
  dayLabel: string; // Sun, Mon, ...
  dayNumber: string; // 12, 13, ...
  isToday: boolean;
}
