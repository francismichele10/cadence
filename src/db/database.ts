import * as SQLite from 'expo-sqlite';

import {
  DocumentRecord,
  MemoryNote,
  MemoryRole,
  NewScheduleEventInput,
  ScheduleEvent,
  UpdateScheduleEventPatch,
} from '@/types/michele';
import { isSameLocalDay } from '@/utils/date';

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

        UPDATE schedule_events
        SET priority = 'High'
        WHERE event_type IN ('class', 'exam', 'assignment') AND priority != 'High';

        UPDATE schedule_events
        SET priority = 'Medium'
        WHERE event_type IN ('reminder', 'goal') AND priority != 'Medium';
      `);

      const cols = await db.getAllAsync<{ name: string }>(
        'PRAGMA table_info(schedule_events)'
      );
      if (!cols.some((c) => c.name === 'completed_date')) {
        await db.execAsync(
          'ALTER TABLE schedule_events ADD COLUMN completed_date TEXT;'
        );
      }

      dbInstance = db;
      return db;
    })();
  }
  return initPromise;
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
  const nextCompletedDate =
    patch.completed_date !== undefined
      ? patch.completed_date
      : existing.completed_date ?? null;

  await db.runAsync(
    `UPDATE schedule_events
     SET title = ?, course_code = ?, lecturer = ?, event_type = ?, priority = ?,
         start_iso = ?, end_iso = ?, location = ?, is_virtual = ?, notes = ?,
         completed = ?, completed_date = ?, updated_at = ?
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
      nextCompletedDate,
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

export async function deleteEventsFromDocumentName(
  fileName: string
): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: number; notification_id: string | null }>(
    `SELECT e.id, e.notification_id
     FROM schedule_events e
     LEFT JOIN documents d ON e.document_id = d.id
     WHERE d.name = ? OR e.notes LIKE ?`,
    [fileName, `%${fileName}%`]
  );
  const notifIds = rows
    .map((r) => r.notification_id)
    .filter((id): id is string => Boolean(id));

  if (rows.length > 0) {
    await db.runAsync(
      `DELETE FROM schedule_events
       WHERE id IN (
         SELECT e.id FROM schedule_events e
         LEFT JOIN documents d ON e.document_id = d.id
         WHERE d.name = ? OR e.notes LIKE ?
       )`,
      [fileName, `%${fileName}%`]
    );
  }
  return notifIds;
}

export async function deleteAllDocumentImportedEvents(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: number; notification_id: string | null }>(
    `SELECT id, notification_id FROM schedule_events WHERE document_id IS NOT NULL`
  );
  const notifIds = rows
    .map((r) => r.notification_id)
    .filter((id): id is string => Boolean(id));

  if (rows.length > 0) {
    await db.runAsync(
      'DELETE FROM schedule_events WHERE document_id IS NOT NULL'
    );
  }
  return notifIds;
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

export async function clearMemoryNotes(): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM memory_notes');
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
