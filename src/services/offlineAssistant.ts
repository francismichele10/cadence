import {
  addMemoryNote,
  deleteEvent,
  getAllEvents,
  insertEvent,
  updateEvent,
} from '@/db/database';
import {
  cancelEventReminder,
  scheduleEventReminder,
} from '@/services/notifications';
import { ScheduleEvent } from '@/types/michele';
import {
  formatShortDate,
  formatTimeRange,
  formatTimeWithMeridiem,
} from '@/utils/date';

const WEEKDAY_MAP: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

function resolveTargetDate(textLower: string): Date {
  const base = new Date();
  base.setSeconds(0, 0);

  if (textLower.includes('tomorrow')) {
    base.setDate(base.getDate() + 1);
    return base;
  }
  if (textLower.includes('today')) {
    return base;
  }

  for (const [name, dayIdx] of Object.entries(WEEKDAY_MAP)) {
    const regex = new RegExp(`\\b${name}\\b`, 'i');
    if (regex.test(textLower)) {
      const diff = (dayIdx - base.getDay() + 7) % 7;
      base.setDate(base.getDate() + (diff === 0 ? 7 : diff));
      return base;
    }
  }

  return base;
}

function inferAcademicHour(hour: number, meridiem?: string): number {
  if (meridiem) {
    const m = meridiem.toLowerCase();
    if (m === 'pm' && hour < 12) return hour + 12;
    if (m === 'am' && hour === 12) return 0;
    return hour;
  }
  // School hours heuristic when AM/PM is omitted: 7-11 -> AM, 12-6 -> PM
  if (hour >= 1 && hour <= 6) return hour + 12;
  return hour;
}

function parseTimeRangeFromText(text: string): {
  startHour: number;
  startMin: number;
  endHour: number;
  endMin: number;
  matchedText: string;
} | null {
  // Matches "7-9", "7:00 - 9:00", "7am-9am", "2:30pm - 4pm", "14:00-16:00"
  const rangeMatch = text.match(
    /\b(?:time\s*[:=]?\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*[-–to]+\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i
  );
  if (rangeMatch) {
    const shRaw = parseInt(rangeMatch[1], 10);
    const sm = rangeMatch[2] ? parseInt(rangeMatch[2], 10) : 0;
    const ehRaw = parseInt(rangeMatch[4], 10);
    const em = rangeMatch[5] ? parseInt(rangeMatch[5], 10) : 0;
    const endMeridiem = rangeMatch[6]?.toLowerCase();
    const startMeridiem =
      rangeMatch[3]?.toLowerCase() ??
      (endMeridiem === 'pm' && shRaw >= 7 && shRaw <= 11
        ? 'am'
        : endMeridiem);

    const startHour =
      shRaw > 12 ? shRaw : inferAcademicHour(shRaw, startMeridiem);
    let endHour = ehRaw > 12 ? ehRaw : inferAcademicHour(ehRaw, endMeridiem);
    if (endHour <= startHour && endHour + 12 <= 23) {
      endHour += 12;
    }

    return {
      startHour,
      startMin: sm,
      endHour,
      endMin: em,
      matchedText: rangeMatch[0],
    };
  }

  // Single time with AM/PM ("10am", "2:30 pm")
  const single12 = text.match(
    /\b(?:time\s*[:=]?\s*|at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i
  );
  if (single12) {
    const startHour = inferAcademicHour(
      parseInt(single12[1], 10),
      single12[3]
    );
    const startMin = single12[2] ? parseInt(single12[2], 10) : 0;
    return {
      startHour,
      startMin,
      endHour: (startHour + 1) % 24,
      endMin: startMin,
      matchedText: single12[0],
    };
  }

  // Single 24h time ("14:30")
  const single24 = text.match(/\b(?:time\s*[:=]?\s*|at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/i);
  if (single24) {
    const startHour = parseInt(single24[1], 10);
    const startMin = parseInt(single24[2], 10);
    return {
      startHour,
      startMin,
      endHour: (startHour + 1) % 24,
      endMin: startMin,
      matchedText: single24[0],
    };
  }

  return null;
}

function extractLecturerFromText(text: string): {
  lecturer: string | null;
  matchedText: string | null;
} {
  // e.g. "lecturer name Mr. Kofi", "lecturer: Dr. Mensah", "with Mr. Kofi"
  const explicitMatch = text.match(
    /\b(?:lecturer(?:\s+name)?|teacher|prof(?:essor)?)\s*(?:is|:|=)?\s*((?:(?:Prof|Dr|Mr|Mrs|Ms|Miss|Ing|Rev|Sr|Sir)\.?\s*)?[A-Z][a-zA-Z'.-]+(?:\s+[A-Z][a-zA-Z'.-]+){0,3})/i
  );
  if (explicitMatch) {
    // Strip trailing "time" if user wrote "lecturer name Mr. Kofi time 7-9"
    const cleaned = explicitMatch[1].replace(/\s+time$/i, '').trim();
    const fullMatched = explicitMatch[0].replace(/\s+time$/i, '');
    return { lecturer: cleaned, matchedText: fullMatched };
  }

  const titleMatch = text.match(
    /\b((?:Prof|Dr|Mr|Mrs|Ms|Miss|Ing|Rev|Sr|Sir)\.?\s+[A-Z][a-zA-Z'.-]+(?:\s+[A-Z][a-zA-Z'.-]+){0,3})/
  );
  if (titleMatch) {
    return { lecturer: titleMatch[1].trim(), matchedText: titleMatch[0] };
  }

  return { lecturer: null, matchedText: null };
}

function findBestMatchingEvent(
  events: ScheduleEvent[],
  textLower: string
): ScheduleEvent | null {
  let targetDay: number | null = null;
  for (const [name, dayIdx] of Object.entries(WEEKDAY_MAP)) {
    if (new RegExp(`\\b${name}\\b`, 'i').test(textLower)) {
      targetDay = dayIdx;
      break;
    }
  }

  const stopWords = new Set([
    'move',
    'my',
    'the',
    'to',
    'virtual',
    'online',
    'in-person',
    'class',
    'lesson',
    'mark',
    'done',
    'complete',
    'delete',
    'remove',
    'remind',
    'me',
    'about',
    'tomorrow',
    'today',
    'switch',
    'change',
    'set',
    'on',
    'at',
    'for',
    ...Object.keys(WEEKDAY_MAP),
  ]);

  const keywords = textLower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w));

  let best: { ev: ScheduleEvent; score: number } | null = null;

  for (const ev of events) {
    const haystack = `${ev.title} ${ev.course_code ?? ''} ${ev.lecturer ?? ''} ${ev.notes ?? ''}`.toLowerCase();
    let score = 0;

    for (const kw of keywords) {
      if (haystack.includes(kw)) score += 3;
    }
    if (targetDay !== null && new Date(ev.start_iso).getDay() === targetDay) {
      score += 2;
    }

    if (score > 0 && (!best || score > best.score)) {
      best = { ev, score };
    }
  }

  return best?.ev ?? null;
}

export async function runOfflineScheduleCommand(
  userText: string
): Promise<{ replyText: string; mutatedSchedule: boolean }> {
  const trimmed = userText.trim();
  const lower = trimmed.toLowerCase();

  await addMemoryNote('user', trimmed, null, 'user_prompt');
  const events = await getAllEvents();

  // 1. Move/switch existing event to virtual or in-person
  if (
    lower.includes('virtual') ||
    lower.includes('online') ||
    lower.includes('in-person') ||
    lower.includes('in person')
  ) {
    const matched = findBestMatchingEvent(events, lower);
    if (matched) {
      const toVirtual = lower.includes('virtual') || lower.includes('online');
      const preservedLocation =
        matched.location && matched.location.toLowerCase() !== 'virtual'
          ? matched.location
          : 'On Campus';
      const updated = await updateEvent(matched.id, {
        is_virtual: toVirtual,
        location: preservedLocation,
        priority: 'High',
      });
      if (updated) {
        await scheduleEventReminder(updated);
        const msg = `Moved "${updated.title}" (${formatShortDate(updated.start_iso)}) to ${
          toVirtual ? 'Virtual' : 'On Campus'
        }.`;
        await addMemoryNote('assistant', msg, updated.id, 'schedule_updated');
        return { replyText: msg, mutatedSchedule: true };
      }
    }
  }

  // 2. Mark event done / completed
  if (
    lower.includes('mark ') ||
    lower.includes('complete') ||
    lower.includes('finished') ||
    lower.includes('done')
  ) {
    const matched = findBestMatchingEvent(events, lower);
    if (matched) {
      await cancelEventReminder(matched.notification_id);
      await updateEvent(matched.id, { completed: true });
      const msg = `Marked "${matched.title}" as completed.`;
      await addMemoryNote('assistant', msg, matched.id, 'schedule_completed');
      return { replyText: msg, mutatedSchedule: true };
    }
  }

  // 3. Delete / cancel event
  if (
    lower.includes('delete ') ||
    lower.includes('remove ') ||
    lower.includes('cancel ')
  ) {
    const matched = findBestMatchingEvent(events, lower);
    if (matched) {
      await cancelEventReminder(matched.notification_id);
      await deleteEvent(matched.id);
      const msg = `Removed "${matched.title}" from your schedule.`;
      await addMemoryNote('assistant', msg, null, 'schedule_deleted');
      return { replyText: msg, mutatedSchedule: true };
    }
  }

  // 4. Add class, schedule, or reminder (e.g. "add IT lecturer name Mr. Kofi time 7-9")
  const isReminder = lower.includes('remind');
  const isAddOrSchedule =
    isReminder ||
    lower.startsWith('add ') ||
    lower.includes('schedule ') ||
    lower.includes('lecturer') ||
    lower.includes('time ') ||
    lower.includes('tomorrow') ||
    Boolean(parseTimeRangeFromText(trimmed));

  if (isAddOrSchedule) {
    const targetDate = resolveTargetDate(lower);
    const parsedRange = parseTimeRangeFromText(trimmed);
    const startHour = parsedRange?.startHour ?? 9;
    const startMin = parsedRange?.startMin ?? 0;
    const endHour = parsedRange?.endHour ?? (startHour + 1) % 24;
    const endMin = parsedRange?.endMin ?? startMin;

    targetDate.setHours(startHour, startMin, 0, 0);
    const endDate = new Date(targetDate);
    endDate.setHours(endHour, endMin, 0, 0);
    if (endDate <= targetDate) {
      endDate.setTime(targetDate.getTime() + 60 * 60 * 1000);
    }

    const { lecturer, matchedText: lecturerRaw } =
      extractLecturerFromText(trimmed);

    let titleWork = trimmed;
    if (lecturerRaw) titleWork = titleWork.replace(lecturerRaw, ' ');
    if (parsedRange?.matchedText) {
      titleWork = titleWork.replace(parsedRange.matchedText, ' ');
    }

    titleWork = titleWork
      .replace(/^(remind me( about)?|add|schedule)\s+/i, '')
      .replace(
        /\b(tomorrow|today|time|lecturer(?:\s+name)?|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi,
        ' '
      )
      .replace(/[,:\-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const title =
      titleWork.length > 0
        ? titleWork.charAt(0).toUpperCase() + titleWork.slice(1)
        : isReminder
          ? 'Reminder'
          : 'New Class';

    const eventType = isReminder
      ? 'reminder'
      : lower.includes('exam')
        ? 'exam'
        : lower.includes('assignment')
          ? 'assignment'
          : 'class';

    const created = await insertEvent({
      title,
      lecturer,
      event_type: eventType,
      priority: eventType === 'reminder' ? 'Medium' : 'High',
      start_iso: targetDate.toISOString(),
      end_iso: endDate.toISOString(),
      is_virtual: lower.includes('virtual') || lower.includes('online'),
      location: lower.includes('virtual') ? 'Virtual' : 'Scheduled',
    });

    await scheduleEventReminder(created, isReminder ? 0 : undefined);
    const msg = `Added "${created.title}"${
      lecturer ? ` (${lecturer})` : ''
    } for ${formatShortDate(created.start_iso)} • ${formatTimeRange(
      created.start_iso,
      created.end_iso
    )}.`;
    await addMemoryNote('assistant', msg, created.id, 'schedule_created');
    return { replyText: msg, mutatedSchedule: true };
  }

  const noteMsg = `Saved note: "${trimmed}"`;
  await addMemoryNote('assistant', noteMsg, null, 'memory_saved');
  return { replyText: noteMsg, mutatedSchedule: false };
}

export function parseCustomClockTime(
  raw: string
): { hour: number; minute: number } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const m12 = trimmed.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i);
  if (m12) {
    const h = inferAcademicHour(parseInt(m12[1], 10), m12[3]);
    const min = m12[2] ? parseInt(m12[2], 10) : 0;
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) return { hour: h, minute: min };
  }
  const m24 = trimmed.match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (m24) {
    return { hour: parseInt(m24[1], 10), minute: parseInt(m24[2], 10) };
  }
  const mHourOnly = trimmed.match(/^(\d{1,2})$/);
  if (mHourOnly) {
    const h = inferAcademicHour(parseInt(mHourOnly[1], 10));
    if (h >= 0 && h <= 23) return { hour: h, minute: 0 };
  }
  return null;
}

export function formatClockPreview(hour: number, minute: number): string {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return formatTimeWithMeridiem(d.toISOString());
}
