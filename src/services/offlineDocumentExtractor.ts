import { DocxTable, PickedSyllabusFile } from '@/services/documentParser';
import { EventType, NewScheduleEventInput, PriorityLevel } from '@/types/michele';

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

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

interface TimeSlot {
  startHour: number;
  startMin: number;
  endHour: number;
  endMin: number;
}

function extractPdfPrintableText(base64Data: string): string {
  const binary = atob(base64Data);
  const chunks: string[] = [];

  const parenRegex = /\(((?:\\.|[^()\\]){2,200})\)/g;
  let match: RegExpExecArray | null;
  while ((match = parenRegex.exec(binary)) !== null) {
    const unescaped = match[1]
      .replace(/\\([()\\])/g, '$1')
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, ' ')
      .replace(/\\t/g, ' ')
      .replace(/[^\x20-\x7E\n]/g, ' ')
      .trim();
    if (/[A-Za-z0-9]{2,}/.test(unescaped)) {
      chunks.push(unescaped);
    }
  }

  if (chunks.length > 0) {
    return chunks.join('\n').slice(0, 40000);
  }

  const asciiRuns = binary.match(/[A-Za-z0-9 ,.:;!?()\-/\n\t@'"&]{6,}/g);
  return asciiRuns ? asciiRuns.join('\n').slice(0, 40000) : '';
}

function to24Hour(hour: number, meridiem: string): number {
  const m = meridiem.toLowerCase();
  if (m === 'pm' && hour < 12) return hour + 12;
  if (m === 'am' && hour === 12) return 0;
  return hour;
}

function parseTimeRange(text: string): TimeSlot | null {
  const range12 = text.match(
    /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*[-–to]+\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i
  );
  if (range12) {
    const endMeridiem = range12[6].toLowerCase();
    let startMeridiem = range12[3]?.toLowerCase();

    const shRaw = parseInt(range12[1], 10);
    const sm = range12[2] ? parseInt(range12[2], 10) : 0;
    const ehRaw = parseInt(range12[4], 10);
    const em = range12[5] ? parseInt(range12[5], 10) : 0;

    if (!startMeridiem) {
      // Handle "12:00 – 1:00 PM" or "11:00 – 12:00 PM" or "7:00 – 8:00 AM"
      if (endMeridiem === 'pm' && shRaw >= 7 && shRaw <= 11) {
        startMeridiem = 'am';
      } else {
        startMeridiem = endMeridiem;
      }
    }

    const startHour = to24Hour(shRaw, startMeridiem);
    const endHour = to24Hour(ehRaw, endMeridiem);
    return { startHour, startMin: sm, endHour, endMin: em };
  }

  const single12 = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (single12) {
    const startHour = to24Hour(parseInt(single12[1], 10), single12[3]);
    const sm = single12[2] ? parseInt(single12[2], 10) : 0;
    return { startHour, startMin: sm, endHour: (startHour + 1) % 24, endMin: sm };
  }

  const range24 = text.match(
    /\b([01]?\d|2[0-3]):([0-5]\d)\s*[-–]\s*([01]?\d|2[0-3]):([0-5]\d)\b/
  );
  if (range24) {
    return {
      startHour: parseInt(range24[1], 10),
      startMin: parseInt(range24[2], 10),
      endHour: parseInt(range24[3], 10),
      endMin: parseInt(range24[4], 10),
    };
  }

  return null;
}

function getNextWeekdayDate(dayOfWeek: number): Date {
  const now = new Date();
  const d = new Date(now);
  d.setSeconds(0, 0);
  const diff = (dayOfWeek - now.getDay() + 7) % 7;
  d.setDate(now.getDate() + diff);
  return d;
}

function parseCellDetails(lines: string[]): {
  title: string | null;
  courseCode: string | null;
  lecturer: string | null;
  location: string | null;
  isVirtual: boolean;
} {
  const normalizedLines = lines
    .map((l) => l.replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  if (normalizedLines.length === 0) {
    return {
      title: null,
      courseCode: null,
      lecturer: null,
      location: null,
      isVirtual: false,
    };
  }

  const joined = normalizedLines.join(' ');
  const isVirtual = /\b(virtual|online|zoom|teams|remote|meet)\b/i.test(joined);

  // 1. Extract Lecturer line-by-line first so full multi-word surnames stay intact
  let lecturer: string | null = null;
  const nonLecturerLines: string[] = [];
  const titlePrefixRegex =
    /^(?:Prof|Dr|Mr|Mrs|Ms|Miss|Ing|Rev|Sr|Sir)(?:\.|\b)\s*/i;

  for (const line of normalizedLines) {
    if (!lecturer && titlePrefixRegex.test(line)) {
      lecturer = line;
    } else {
      nonLecturerLines.push(line);
    }
  }

  let workingText = nonLecturerLines.join(' ').replace(/\s+/g, ' ').trim();

  // Fallback inline lecturer regex if lecturer was on the same line as course/room
  if (!lecturer) {
    const inlineLecturerRegex =
      /\b((?:Prof|Dr|Mr|Mrs|Ms|Miss|Ing|Rev|Sr|Sir)\.?\s*(?:[A-Z]\.?|[A-Z][a-zA-Z'-]+)(?:\s+(?:[A-Z]\.?|[a-z]{1,3}|[A-Z][a-zA-Z'-]+)){0,5})/;
    const lectMatch = workingText.match(inlineLecturerRegex);
    if (lectMatch) {
      lecturer = lectMatch[1].trim();
      workingText = workingText.replace(lectMatch[0], ' ').replace(/\s+/g, ' ').trim();
    }
  }

  // 2. Extract Course Code & Room Code from remaining non-lecturer text
  let courseCode: string | null = null;
  let location: string | null = null;

  const roomRegex =
    /\b((?:CLT|BCPL|BTLT|BTELT|LT|ROOM|LAB|HALL|BLK|BLOCK)\s*-?\s*\d{2,4}(?:\s*[A-Z])?)\b/i;
  const roomMatch = workingText.match(roomRegex);
  if (roomMatch) {
    location = roomMatch[1].replace(/\s+/g, ' ').trim();
  }

  const courseCodeRegex = /\b([A-Z]{2,6}\s*-?\s*\d{3,4}[A-Z]?)\b/g;
  const codeMatches = [...workingText.matchAll(courseCodeRegex)].map((m) =>
    m[1].replace(/\s+/g, ' ').trim()
  );

  for (const code of codeMatches) {
    if (location && code.toUpperCase() === location.toUpperCase()) {
      continue;
    }
    if (!location && /^(CLT|BCPL|BTLT|BTELT|LT|RM|LAB)\b/i.test(code)) {
      location = code;
      continue;
    }
    if (!courseCode) {
      courseCode = code;
    } else if (!location) {
      location = code;
    }
  }

  let remaining = workingText;
  if (courseCode) remaining = remaining.replace(courseCode, ' ');
  if (location) remaining = remaining.replace(location, ' ');
  remaining = remaining.replace(/[|•\-–,]+/g, ' ').replace(/\s+/g, ' ').trim();

  if (remaining.length < 3 && !courseCode && !lecturer) {
    return {
      title: null,
      courseCode,
      lecturer,
      location: location ?? (isVirtual ? 'Virtual' : null),
      isVirtual,
    };
  }

  const title = remaining.length >= 3 ? remaining : courseCode;

  return {
    title,
    courseCode,
    lecturer,
    location: location ?? (isVirtual ? 'Virtual' : null),
    isVirtual,
  };
}

function matchWeekday(text: string): number | null {
  for (const [name, idx] of Object.entries(WEEKDAY_MAP)) {
    if (new RegExp(`\\b${name}\\b`, 'i').test(text)) {
      return idx;
    }
  }
  return null;
}

function extractFromTimetableTables(
  tables: DocxTable[],
  fileName: string
): NewScheduleEventInput[] {
  const events: NewScheduleEventInput[] = [];

  for (const table of tables) {
    if (table.rows.length < 2) continue;

    // Strategy A: Header row contains time slots (columns = times, rows = weekdays)
    let headerRowIdx = -1;
    let columnSlots: (TimeSlot | null)[] = [];

    for (let r = 0; r < Math.min(3, table.rows.length); r++) {
      const expanded: (TimeSlot | null)[] = [];
      let slotCount = 0;

      for (const cell of table.rows[r]) {
        const text = cell.lines.join(' ');
        const slot = parseTimeRange(text);
        if (slot) slotCount += 1;
        for (let s = 0; s < cell.colSpan; s++) {
          expanded.push(slot);
        }
      }

      if (slotCount >= 2) {
        headerRowIdx = r;
        columnSlots = expanded;
        break;
      }
    }

    if (headerRowIdx !== -1) {
      // Process each day row below the header
      for (let r = headerRowIdx + 1; r < table.rows.length; r++) {
        const row = table.rows[r];
        if (row.length === 0) continue;

        const firstCellText = row[0].lines.join(' ').trim().toLowerCase();
        const dayOfWeek = matchWeekday(firstCellText);
        if (dayOfWeek === null) continue;

        const targetDate = getNextWeekdayDate(dayOfWeek);
        let colCursor = 0;

        for (const cell of row) {
          const startCol = colCursor;
          const endCol = colCursor + cell.colSpan - 1;
          colCursor += cell.colSpan;

          // Skip the day name column itself
          if (startCol === 0) continue;

          const details = parseCellDetails(cell.lines);
          if (!details.title) continue;

          const startSlot = columnSlots[startCol] ?? null;
          const endSlot = columnSlots[endCol] ?? startSlot;

          const startHour = startSlot?.startHour ?? 9;
          const startMin = startSlot?.startMin ?? 0;
          const endHour = endSlot?.endHour ?? (startHour + 1) % 24;
          const endMin = endSlot?.endMin ?? startMin;

          const startDate = new Date(targetDate);
          startDate.setHours(startHour, startMin, 0, 0);
          const endDate = new Date(targetDate);
          endDate.setHours(endHour, endMin, 0, 0);
          if (endDate <= startDate) {
            endDate.setTime(startDate.getTime() + 60 * 60 * 1000);
          }

          const lowerTitle = details.title.toLowerCase();
          const eventType: EventType = /\b(exam|midterm|final|quiz)\b/.test(
            lowerTitle
          )
            ? 'exam'
            : 'class';
          const priority: PriorityLevel = 'High';

          events.push({
            title: details.title,
            course_code: details.courseCode,
            lecturer: details.lecturer,
            event_type: eventType,
            priority,
            start_iso: startDate.toISOString(),
            end_iso: endDate.toISOString(),
            location: details.location ?? 'On Campus',
            is_virtual: details.isVirtual,
            notes: `Imported offline from ${fileName}`,
          });
        }
      }
      continue;
    }

    // Strategy B: Transposed grid where header row contains weekdays & rows are time slots
    let dayHeaderRowIdx = -1;
    let columnDays: (number | null)[] = [];

    for (let r = 0; r < Math.min(3, table.rows.length); r++) {
      const expanded: (number | null)[] = [];
      let dayCount = 0;

      for (const cell of table.rows[r]) {
        const text = cell.lines.join(' ');
        const day = matchWeekday(text);
        if (day !== null) dayCount += 1;
        for (let s = 0; s < cell.colSpan; s++) {
          expanded.push(day);
        }
      }

      if (dayCount >= 2) {
        dayHeaderRowIdx = r;
        columnDays = expanded;
        break;
      }
    }

    if (dayHeaderRowIdx !== -1) {
      for (let r = dayHeaderRowIdx + 1; r < table.rows.length; r++) {
        const row = table.rows[r];
        if (row.length === 0) continue;

        const timeSlot = parseTimeRange(row[0].lines.join(' '));
        let colCursor = 0;

        for (const cell of row) {
          const startCol = colCursor;
          colCursor += cell.colSpan;

          if (startCol === 0 && timeSlot) continue;

          const dayOfWeek = columnDays[startCol];
          if (dayOfWeek === null || dayOfWeek === undefined) continue;

          const details = parseCellDetails(cell.lines);
          if (!details.title) continue;

          const targetDate = getNextWeekdayDate(dayOfWeek);
          const cellSlot = timeSlot ?? parseTimeRange(cell.lines.join(' '));
          const startHour = cellSlot?.startHour ?? 9;
          const startMin = cellSlot?.startMin ?? 0;
          const endHour = cellSlot?.endHour ?? (startHour + 1) % 24;
          const endMin = cellSlot?.endMin ?? startMin;

          const startDate = new Date(targetDate);
          startDate.setHours(startHour, startMin, 0, 0);
          const endDate = new Date(targetDate);
          endDate.setHours(endHour, endMin, 0, 0);
          if (endDate <= startDate) {
            endDate.setTime(startDate.getTime() + 60 * 60 * 1000);
          }

          const lowerTitle = details.title.toLowerCase();
          const eventType: EventType = /\b(exam|midterm|final|quiz)\b/.test(
            lowerTitle
          )
            ? 'exam'
            : 'class';

          events.push({
            title: details.title,
            course_code: details.courseCode,
            lecturer: details.lecturer,
            event_type: eventType,
            priority: 'High',
            start_iso: startDate.toISOString(),
            end_iso: endDate.toISOString(),
            location: details.location ?? 'On Campus',
            is_virtual: details.isVirtual,
            notes: `Imported offline from ${fileName}`,
          });
        }
      }
    }
  }

  return events;
}

function parseDateFromLine(line: string, fallbackOffsetDays: number): Date {
  const now = new Date();
  const result = new Date(now);
  result.setSeconds(0, 0);

  const monthMatch = line.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:,?\s*(\d{4}))?\b/i
  );
  if (monthMatch) {
    const month = MONTH_MAP[monthMatch[1].toLowerCase()];
    const day = parseInt(monthMatch[2], 10);
    const year = monthMatch[3] ? parseInt(monthMatch[3], 10) : now.getFullYear();
    if (month !== undefined && day >= 1 && day <= 31) {
      result.setFullYear(year, month, day);
      return result;
    }
  }

  const isoMatch = line.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (isoMatch) {
    result.setFullYear(
      parseInt(isoMatch[1], 10),
      parseInt(isoMatch[2], 10) - 1,
      parseInt(isoMatch[3], 10)
    );
    return result;
  }

  const slashMatch = line.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (slashMatch) {
    const m = parseInt(slashMatch[1], 10) - 1;
    const d = parseInt(slashMatch[2], 10);
    const yRaw = slashMatch[3] ? parseInt(slashMatch[3], 10) : now.getFullYear();
    const y = yRaw < 100 ? 2000 + yRaw : yRaw;
    if (m >= 0 && m <= 11 && d >= 1 && d <= 31) {
      result.setFullYear(y, m, d);
      return result;
    }
  }

  for (const [name, dayIdx] of Object.entries(WEEKDAY_MAP)) {
    if (new RegExp(`\\b${name}\\b`, 'i').test(line)) {
      return getNextWeekdayDate(dayIdx);
    }
  }

  result.setDate(now.getDate() + fallbackOffsetDays);
  return result;
}

function inferEventType(lineLower: string): EventType {
  if (/\b(exam|midterm|final|quiz|test)\b/.test(lineLower)) return 'exam';
  if (
    /\b(assignment|homework|hw|project|lab report|due|submission|paper)\b/.test(
      lineLower
    )
  ) {
    return 'assignment';
  }
  if (/\b(reminder|office hours|meeting)\b/.test(lineLower)) return 'reminder';
  return 'class';
}

function inferPriority(type: EventType): PriorityLevel {
  return type === 'reminder' ? 'Medium' : 'High';
}

export function extractScheduleOffline(file: PickedSyllabusFile): {
  summary: string;
  events: NewScheduleEventInput[];
} {
  // 1. First, if DOCX tables are present, use the structured timetable parser (handles colSpan + time headers)
  if (file.extractedTables && file.extractedTables.length > 0) {
    const tableEvents = extractFromTimetableTables(
      file.extractedTables,
      file.name
    );
    if (tableEvents.length > 0) {
      return {
        summary: `Parsed timetable offline (${tableEvents.length} classes extracted from ${file.name}).`,
        events: tableEvents,
      };
    }
  }

  // 2. Otherwise parse text lines (PDFs or non-table Word documents)
  const rawText =
    file.extractedText && file.extractedText.trim().length > 0
      ? file.extractedText
      : extractPdfPrintableText(file.base64Data);

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length >= 6);

  const events: NewScheduleEventInput[] = [];
  const seenTitles = new Set<string>();

  for (const line of lines) {
    const lower = line.toLowerCase();
    const time = parseTimeRange(line);
    const hasDateHint =
      /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|mon|tue|wed|thu|fri|sat|sun)\b/i.test(
        line
      ) || /\b\d{1,2}\/\d{1,2}\b|\b\d{4}-\d{1,2}-\d{1,2}\b/.test(line);
    const hasAcademicKeyword =
      /\b(class|lecture|lab|seminar|exam|midterm|final|quiz|assignment|homework|project|due|course)\b/i.test(
        line
      );

    if (!time && !(hasDateHint && hasAcademicKeyword)) {
      continue;
    }

    const details = parseCellDetails([line]);
    const eventType = inferEventType(lower);
    const priority = inferPriority(eventType);
    const dateObj = parseDateFromLine(line, events.length === 0 ? 0 : 1);

    const startHour = time?.startHour ?? 9;
    const startMin = time?.startMin ?? 0;
    const endHour = time?.endHour ?? (startHour + 1) % 24;
    const endMin = time?.endMin ?? startMin;

    const startDate = new Date(dateObj);
    startDate.setHours(startHour, startMin, 0, 0);
    const endDate = new Date(dateObj);
    endDate.setHours(endHour, endMin, 0, 0);
    if (endDate <= startDate) {
      endDate.setTime(startDate.getTime() + 60 * 60 * 1000);
    }

    const title = (details.title || line).slice(0, 64).trim();
    const dedupeKey = `${title.toLowerCase()}-${startDate.toDateString()}`;
    if (seenTitles.has(dedupeKey)) continue;
    seenTitles.add(dedupeKey);

    events.push({
      title,
      course_code: details.courseCode,
      lecturer: details.lecturer,
      event_type: eventType,
      priority,
      start_iso: startDate.toISOString(),
      end_iso: endDate.toISOString(),
      location: details.location ?? 'From Document',
      is_virtual: details.isVirtual,
      notes: `Extracted offline from ${file.name}`,
    });

    if (events.length >= 25) break;
  }

  if (events.length === 0) {
    const baseName = file.name.replace(/\.[^.]+$/, '');
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(9, 0, 0, 0);
    const end = new Date(tomorrow.getTime() + 45 * 60 * 1000);

    events.push({
      title: `Review ${baseName}`,
      course_code: null,
      lecturer: null,
      event_type: 'reminder',
      priority: 'Medium',
      start_iso: tomorrow.toISOString(),
      end_iso: end.toISOString(),
      location: 'Offline File',
      is_virtual: false,
      notes: 'Parsed locally on device. Tap to adjust time or details.',
    });
  }

  return {
    summary: `Parsed offline on device (${events.length} item${
      events.length === 1 ? '' : 's'
    } extracted from ${file.name}).`,
    events,
  };
}
