import * as SQLite from 'expo-sqlite';

import {
  DocumentRecord,
  MemoryNote,
  MemoryRole,
  NewScheduleEventInput,
  ScheduleEvent,
  UpdateScheduleEventPatch,
} from '@/types/michele';
import { buildLocalIso, isSameLocalDay } from '@/utils/date';

let dbInstance: SQLite.SQLiteDatabase | null = null;
let initPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) return dbInstance;
  if (!initPromise) {
    initPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('michele.db');
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS documents (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          uri TEXT NOT NULL,
          size_bytes INTEGER NOT NULL DEFAULT 0,
          raw_summary TEXT,
          extracted_count INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'processing',
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS schedule_events (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          course_code TEXT,
          lecturer TEXT,
          event_type TEXT NOT NULL DEFAULT 'class',
          priority TEXT NOT NULL DEFAULT 'Medium',
          start_iso TEXT NOT NULL,
          end_iso TEXT,
          location TEXT,
          is_virtual INTEGER NOT NULL DEFAULT 0,
          notes TEXT,
          document_id INTEGER REFERENCES documents(id) ON DELETE SET NULL,
          notification_id TEXT,
          completed INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS memory_notes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          role TEXT NOT NULL DEFAULT 'assistant',
          content TEXT NOT NULL,
          related_event_id INTEGER REFERENCES schedule_events(id) ON DELETE SET NULL,
          action_type TEXT,
          created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_schedule_events_start
          ON schedule_events(start_iso);
        CREATE INDEX IF NOT EXISTS idx_memory_notes_created
          ON memory_notes(created_at DESC);
      `);

      await seedInitialDataIfEmpty(db);
      dbInstance = db;
      return db;
    })();
  }
  return initPromise;
}

function getNextWeekdayOffset(targetDayOfWeek: number): number {
  const today = new Date().getDay();
  const diff = (targetDayOfWeek - today + 7) % 7;
  return diff === 0 ? 0 : diff;
}

async function seedInitialDataIfEmpty(db: SQLite.SQLiteDatabase): Promise<void> {
  const countRow = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM schedule_events'
  );
  const noteRow = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM memory_notes'
  );

  if ((countRow?.count ?? 0) > 0 || (noteRow?.count ?? 0) > 0) {
    return;
  }

  const nowIso = new Date().toISOString();
  const thursdayOffset = getNextWeekdayOffset(4); // Thursday

  const seeds: NewScheduleEventInput[] = [
    {
      title: 'Calculus II Lecture',
      course_code: 'MATH 204',
      lecturer: 'Dr. Elena Vance',
      event_type: 'class',
      priority: 'Medium',
      start_iso: buildLocalIso(0, 14, 0),
      end_iso: buildLocalIso(0, 15, 0),
      location: 'Science Hall 204',
      is_virtual: false,
      notes: 'Multivariable integration and Stokes theorem review.',
    },
    {
      title: 'Database Systems Lab',
      course_code: 'CS 310',
      lecturer: 'Prof. Marcus Chen',
      event_type: 'class',
      priority: 'High',
      start_iso: buildLocalIso(0, 18, 0),
      end_iso: buildLocalIso(0, 19, 0),
      location: 'Engineering Lab B',
      is_virtual: false,
      notes: 'Query optimization and SQLite indexing workshop.',
    },
    {
      title: 'Calculus Problem Set 4',
      course_code: 'MATH 204',
      lecturer: 'Dr. Elena Vance',
      event_type: 'assignment',
      priority: 'High',
      start_iso: buildLocalIso(1, 10, 30),
      end_iso: buildLocalIso(1, 11, 30),
      location: 'Canvas Portal',
      is_virtual: true,
      notes: 'Submit PDF solutions before noon.',
    },
    {
      title: 'Human-Computer Design',
      course_code: 'DES 220',
      lecturer: 'Nafa Den',
      event_type: 'class',
      priority: 'Medium',
      start_iso: buildLocalIso(1, 15, 0),
      end_iso: buildLocalIso(1, 16, 30),
      location: 'Studio 12',
      is_virtual: false,
      notes: 'Mobile typography and pastel UI critique.',
    },
    {
      title: 'Thursday Calculus Seminar',
      course_code: 'MATH 204',
      lecturer: 'Dr. Elena Vance',
      event_type: 'class',
      priority: 'High',
      start_iso: buildLocalIso(thursdayOffset === 0 ? 7 : thursdayOffset, 11, 0),
      end_iso: buildLocalIso(thursdayOffset === 0 ? 7 : thursdayOffset, 12, 30),
      location: 'Science Hall 101',
      is_virtual: false,
      notes: 'Weekly problem walkthrough with TA.',
    },
  ];

  for (const item of seeds) {
    await db.runAsync(
      `INSERT INTO schedule_events (
        title, course_code, lecturer, event_type, priority,
        start_iso, end_iso, location, is_virtual, notes,
        document_id, notification_id, completed, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 0, ?, ?)`,
      [
        item.title,
        item.course_code ?? null,
        item.lecturer ?? null,
        item.event_type,
        item.priority,
        item.start_iso,
        item.end_iso ?? null,
        item.location ?? null,
        item.is_virtual ? 1 : 0,
        item.notes ?? null,
        nowIso,
        nowIso,
      ]
    );
  }

  await db.runAsync(
    `INSERT INTO memory_notes (role, content, related_event_id, action_type, created_at)
     VALUES (?, ?, NULL, ?, ?)`,
    [
      'assistant',
      'Hey Francis, your classes and reminders are synced offline. Upload a syllabus or tell me to reschedule anytime!',
      'welcome',
      nowIso,
    ]
  );
}

export async function initDatabase(): Promise<void> {
  await getDb();
}

export async function getAllEvents(): Promise<ScheduleEvent[]> {
  const db = await getDb();
  return db.getAllAsync<ScheduleEvent>(
    'SELECT * FROM schedule_events ORDER BY start_iso ASC'
  );
}

export async function getEventsForDate(dateKey: string): Promise<ScheduleEvent[]> {
  const all = await getAllEvents();
  return all.filter((ev) => isSameLocalDay(ev.start_iso, dateKey));
}

export async function getUpcomingNextEvent(): Promise<ScheduleEvent | null> {
  const db = await getDb();
  const nowIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const next = await db.getFirstAsync<ScheduleEvent>(
    `SELECT * FROM schedule_events
     WHERE completed = 0 AND start_iso >= ?
     ORDER BY start_iso ASC LIMIT 1`,
    [nowIso]
  );
  if (next) return next;
  return db.getFirstAsync<ScheduleEvent>(
    'SELECT * FROM schedule_events WHERE completed = 0 ORDER BY start_iso DESC LIMIT 1'
  );
}

export async function insertEvent(input: NewScheduleEventInput): Promise<ScheduleEvent> {
  const db = await getDb();
  const nowIso = new Date().toISOString();
  const res = await db.runAsync(
    `INSERT INTO schedule_events (
      title, course_code, lecturer, event_type, priority,
      start_iso, end_iso, location, is_virtual, notes,
      document_id, notification_id, completed, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?)`,
    [
      input.title,
      input.course_code ?? null,
      input.lecturer ?? null,
      input.event_type,
      input.priority,
      input.start_iso,
      input.end_iso ?? null,
      input.location ?? null,
      input.is_virtual ? 1 : 0,
      input.notes ?? null,
      input.document_id ?? null,
      nowIso,
      nowIso,
    ]
  );

  const created = await db.getFirstAsync<ScheduleEvent>(
    'SELECT * FROM schedule_events WHERE id = ?',
    [res.lastInsertRowId]
  );
  if (!created) {
    throw new Error('Failed to load newly inserted schedule event.');
  }
  return created;
}

export async function updateEvent(
  id: number,
  patch: UpdateScheduleEventPatch
): Promise<ScheduleEvent | null> {
  const db = await getDb();
  const existing = await db.getFirstAsync<ScheduleEvent>(
    'SELECT * FROM schedule_events WHERE id = ?',
    [id]
  );
  if (!existing) return null;

  const nowIso = new Date().toISOString();
  const nextTitle = patch.title ?? existing.title;
  const nextCourse =
    patch.course_code !== undefined ? patch.course_code : existing.course_code;
  const nextLecturer =
    patch.lecturer !== undefined ? patch.lecturer : existing.lecturer;
  const nextType = patch.event_type ?? existing.event_type;
  const nextPriority = patch.priority ?? existing.priority;
  const nextStart = patch.start_iso ?? existing.start_iso;
  const nextEnd = patch.end_iso !== undefined ? patch.end_iso : existing.end_iso;
  const nextLocation =
    patch.location !== undefined ? patch.location : existing.location;
  const nextVirtual =
    patch.is_virtual !== undefined ? (patch.is_virtual ? 1 : 0) : existing.is_virtual;
  const nextNotes = patch.notes !== undefined ? patch.notes : existing.notes;
  const nextCompleted =
    patch.completed !== undefined ? (patch.completed ? 1 : 0) : existing.completed;

  await db.runAsync(
    `UPDATE schedule_events
     SET title = ?, course_code = ?, lecturer = ?, event_type = ?, priority = ?,
         start_iso = ?, end_iso = ?, location = ?, is_virtual = ?, notes = ?,
         completed = ?, updated_at = ?
     WHERE id = ?`,
    [
      nextTitle,
      nextCourse,
      nextLecturer,
      nextType,
      nextPriority,
      nextStart,
      nextEnd,
      nextLocation,
      nextVirtual,
      nextNotes,
      nextCompleted,
      nowIso,
      id,
    ]
  );

  return db.getFirstAsync<ScheduleEvent>(
    'SELECT * FROM schedule_events WHERE id = ?',
    [id]
  );
}

export async function updateEventNotificationId(
  id: number,
  notificationId: string | null
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE schedule_events SET notification_id = ?, updated_at = ? WHERE id = ?',
    [notificationId, new Date().toISOString(), id]
  );
}

export async function deleteEvent(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM schedule_events WHERE id = ?', [id]);
}

export async function findMatchingEvents(query: string): Promise<ScheduleEvent[]> {
  const db = await getDb();
  const q = `%${query.trim().toLowerCase()}%`;
  return db.getAllAsync<ScheduleEvent>(
    `SELECT * FROM schedule_events
     WHERE LOWER(title) LIKE ?
        OR LOWER(COALESCE(course_code, '')) LIKE ?
        OR LOWER(COALESCE(lecturer, '')) LIKE ?
        OR LOWER(COALESCE(location, '')) LIKE ?
        OR LOWER(COALESCE(notes, '')) LIKE ?
     ORDER BY start_iso ASC`,
    [q, q, q, q, q]
  );
}

export async function insertDocument(doc: {
  name: string;
  mime_type: string;
  uri: string;
  size_bytes: number;
}): Promise<DocumentRecord> {
  const db = await getDb();
  const nowIso = new Date().toISOString();
  const res = await db.runAsync(
    `INSERT INTO documents (name, mime_type, uri, size_bytes, raw_summary, extracted_count, status, created_at)
     VALUES (?, ?, ?, ?, NULL, 0, 'processing', ?)`,
    [doc.name, doc.mime_type, doc.uri, doc.size_bytes, nowIso]
  );
  const created = await db.getFirstAsync<DocumentRecord>(
    'SELECT * FROM documents WHERE id = ?',
    [res.lastInsertRowId]
  );
  if (!created) throw new Error('Failed to create document record.');
  return created;
}

export async function updateDocumentResult(
  id: number,
  status: 'processed' | 'failed',
  rawSummary: string | null,
  extractedCount: number
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE documents
     SET status = ?, raw_summary = ?, extracted_count = ?
     WHERE id = ?`,
    [status, rawSummary, extractedCount, id]
  );
}

export async function getAllDocuments(): Promise<DocumentRecord[]> {
  const db = await getDb();
  return db.getAllAsync<DocumentRecord>(
    'SELECT * FROM documents ORDER BY created_at DESC'
  );
}

export async function addMemoryNote(
  role: MemoryRole,
  content: string,
  relatedEventId: number | null = null,
  actionType: string | null = null
): Promise<MemoryNote> {
  const db = await getDb();
  const nowIso = new Date().toISOString();
  const res = await db.runAsync(
    `INSERT INTO memory_notes (role, content, related_event_id, action_type, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [role, content, relatedEventId, actionType, nowIso]
  );
  const created = await db.getFirstAsync<MemoryNote>(
    'SELECT * FROM memory_notes WHERE id = ?',
    [res.lastInsertRowId]
  );
  if (!created) throw new Error('Failed to insert memory note.');
  return created;
}

export async function getMemoryNotes(limit: number = 30): Promise<MemoryNote[]> {
  const db = await getDb();
  return db.getAllAsync<MemoryNote>(
    'SELECT * FROM memory_notes ORDER BY id DESC LIMIT ?',
    [limit]
  );
}

export async function searchAll(query: string): Promise<{
  events: ScheduleEvent[];
  documents: DocumentRecord[];
  notes: MemoryNote[];
}> {
  const db = await getDb();
  const q = `%${query.trim().toLowerCase()}%`;
  const [events, documents, notes] = await Promise.all([
    findMatchingEvents(query),
    db.getAllAsync<DocumentRecord>(
      `SELECT * FROM documents
       WHERE LOWER(name) LIKE ? OR LOWER(COALESCE(raw_summary, '')) LIKE ?
       ORDER BY created_at DESC`,
      [q, q]
    ),
    db.getAllAsync<MemoryNote>(
      `SELECT * FROM memory_notes
       WHERE LOWER(content) LIKE ?
       ORDER BY id DESC LIMIT 20`,
      [q]
    ),
  ]);
  return { events, documents, notes };
}
