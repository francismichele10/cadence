import Constants from 'expo-constants';
import {
  AndroidImportance,
  AndroidNotificationPriority,
  AndroidNotificationVisibility,
  SchedulableTriggerInputTypes,
  cancelScheduledNotificationAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setBadgeCountAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';

import { updateEventNotificationId } from '@/db/database';
import { ScheduleEvent } from '@/types/michele';
import { formatTimeWithMeridiem, isWeeklyRecurringEvent } from '@/utils/date';

export const HIGH_IMPORTANCE_CHANNEL_ID = 'cadence-reminders-high';

const isExpoGo = Constants.appOwnership === 'expo';

try {
  setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
} catch {
  // Ignore handler initialization errors in unsupported clients
}

export interface NotificationSetupResult {
  granted: boolean;
  canAskAgain: boolean;
  channelConfigured: boolean;
}

export async function initializeNotifications(): Promise<NotificationSetupResult> {
  if (Platform.OS === 'web') {
    return { granted: false, canAskAgain: false, channelConfigured: false };
  }

  let channelConfigured = false;
  if (Platform.OS === 'android' && !isExpoGo) {
    try {
      await setNotificationChannelAsync(HIGH_IMPORTANCE_CHANNEL_ID, {
        name: 'Class & Deadline Reminders',
        description: 'High-priority exact reminders before classes, exams, and deadlines.',
        importance: AndroidImportance.MAX,
        vibrationPattern: [0, 250, 180, 250],
        lightColor: '#18C690',
        sound: 'default',
        enableVibrate: true,
        enableLights: true,
        bypassDnd: true,
        lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      });
      channelConfigured = true;
    } catch (error) {
      console.warn('Skipping Android notification channel setup:', error);
    }
  }

  try {
    const current = await getPermissionsAsync();
    let status = current.status;
    let canAskAgain = current.canAskAgain;

    if (status !== 'granted') {
      const requested = await requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: true,
          allowSound: true,
          allowCriticalAlerts: false,
        },
      });
      status = requested.status;
      canAskAgain = requested.canAskAgain;
    }

    return {
      granted: status === 'granted',
      canAskAgain,
      channelConfigured,
    };
  } catch (error) {
    console.warn('Notification permission check failed:', error);
    return {
      granted: false,
      canAskAgain: false,
      channelConfigured,
    };
  }
}

function parseNotificationIds(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

export async function cancelEventReminder(
  notificationId: string | null | undefined
): Promise<void> {
  const ids = parseNotificationIds(notificationId);
  if (ids.length === 0 || Platform.OS === 'web') return;
  await Promise.all(
    ids.map(async (id) => {
      try {
        await cancelScheduledNotificationAsync(id);
      } catch {
        // Notification may already have fired or been cleared
      }
    })
  );
}

interface ScheduledReminderSpec {
  triggerDate: Date;
  weekly: boolean;
  title: string;
  body: string;
}

function buildReminderSpecs(
  event: ScheduleEvent,
  leadMinutes?: number
): ScheduledReminderSpec[] {
  const start = new Date(event.start_iso);
  const startMs = start.getTime();
  if (Number.isNaN(startMs)) return [];

  const nowMs = Date.now();
  const modeTag =
    event.is_virtual === 1 ? 'Virtual' : event.location || 'Scheduled';
  const timeText = formatTimeWithMeridiem(event.start_iso);
  const codeSuffix = event.course_code ? ` (${event.course_code})` : '';
  const specs: ScheduledReminderSpec[] = [];

  if (event.event_type === 'reminder' || leadMinutes !== undefined) {
    const lead = leadMinutes ?? 0;
    let triggerMs = startMs - lead * 60 * 1000;
    if (triggerMs <= nowMs) {
      if (startMs > nowMs + 15000) {
        triggerMs = Math.min(startMs - 10000, nowMs + 10000);
      } else {
        return [];
      }
    }
    specs.push({
      triggerDate: new Date(triggerMs),
      weekly: false,
      title: `Cadence Reminder: ${event.title}`,
      body: `${timeText} • ${modeTag}${codeSuffix}`,
    });
    return specs;
  }

  const isExam = event.event_type === 'exam';
  const isAssignment = event.event_type === 'assignment';
  const leadMins = isExam || isAssignment ? 60 : 15;
  const leadMs = startMs - leadMins * 60 * 1000;

  const leadPrefix = isExam
    ? 'Exam Reminder'
    : isAssignment
      ? 'Deadline Coming Up'
      : 'Upcoming Class';
  const leadCue = isExam || isAssignment ? 'In 1 hour' : 'In 15 min';

  if (isWeeklyRecurringEvent(event)) {
    specs.push({
      triggerDate: new Date(leadMs),
      weekly: true,
      title: `${leadPrefix}: ${event.title}`,
      body: `${leadCue} (${timeText}) • ${modeTag}${codeSuffix}`,
    });
    const startPrefix = isExam
      ? 'Exam Starting Now'
      : isAssignment
        ? 'Deadline Now'
        : 'Class Starting Now';
    specs.push({
      triggerDate: new Date(startMs),
      weekly: true,
      title: `${startPrefix}: ${event.title}`,
      body: `It's time (${timeText}) • ${modeTag}${codeSuffix}`,
    });
    return specs;
  }

  if (leadMs > nowMs) {
    specs.push({
      triggerDate: new Date(leadMs),
      weekly: false,
      title: `${leadPrefix}: ${event.title}`,
      body: `${leadCue} (${timeText}) • ${modeTag}${codeSuffix}`,
    });
  } else if (startMs > nowMs + 30000) {
    specs.push({
      triggerDate: new Date(nowMs + 10000),
      weekly: false,
      title: `${leadPrefix}: ${event.title}`,
      body: `Starting soon (${timeText}) • ${modeTag}${codeSuffix}`,
    });
  }

  // Second reminder right at the exact start time
  if (startMs > nowMs + 5000) {
    const startPrefix = isExam
      ? 'Exam Starting Now'
      : isAssignment
        ? 'Deadline Now'
        : 'Class Starting Now';
    specs.push({
      triggerDate: new Date(startMs),
      weekly: false,
      title: `${startPrefix}: ${event.title}`,
      body: `It's time (${timeText}) • ${modeTag}${codeSuffix}`,
    });
  }

  return specs;
}

export async function scheduleEventReminder(
  event: ScheduleEvent,
  leadMinutes?: number,
  cachedSetup?: NotificationSetupResult
): Promise<string | null> {
  if (Platform.OS === 'web') return null;

  if (event.notification_id) {
    await cancelEventReminder(event.notification_id);
  }

  if (event.completed === 1 && !isWeeklyRecurringEvent(event)) {
    await updateEventNotificationId(event.id, null);
    return null;
  }

  const specs = buildReminderSpecs(event, leadMinutes);
  if (specs.length === 0) {
    await updateEventNotificationId(event.id, null);
    return null;
  }

  const setup = cachedSetup ?? (await initializeNotifications());
  if (!setup.granted) {
    return null;
  }

  const scheduledIds: string[] = [];
  for (const spec of specs) {
    try {
      const id = await scheduleNotificationAsync({
        content: {
          title: spec.title,
          body: spec.body,
          sound: 'default',
          badge: 1,
          data: {
            eventId: event.id,
            eventType: event.event_type,
          },
          ...(Platform.OS === 'android'
            ? {
                priority: AndroidNotificationPriority.MAX,
              }
            : {}),
        },
        trigger: spec.weekly
          ? {
              type: SchedulableTriggerInputTypes.WEEKLY,
              weekday: spec.triggerDate.getDay() + 1,
              hour: spec.triggerDate.getHours(),
              minute: spec.triggerDate.getMinutes(),
              ...(Platform.OS === 'android' && setup.channelConfigured
                ? { channelId: HIGH_IMPORTANCE_CHANNEL_ID }
                : {}),
            }
          : {
              type: SchedulableTriggerInputTypes.DATE,
              date: spec.triggerDate,
              ...(Platform.OS === 'android' && setup.channelConfigured
                ? { channelId: HIGH_IMPORTANCE_CHANNEL_ID }
                : {}),
            },
      });
      scheduledIds.push(id);
    } catch (error) {
      console.warn('Unable to schedule local notification:', error);
    }
  }

  const combinedId = scheduledIds.length > 0 ? scheduledIds.join(',') : null;
  await updateEventNotificationId(event.id, combinedId);
  return combinedId;
}

export async function syncAllUpcomingReminders(
  events: ScheduleEvent[],
  forceResyncRecurring = false
): Promise<number> {
  if (Platform.OS === 'web') return 0;
  let scheduled = 0;
  for (const ev of events) {
    const needsWeeklyUpgrade =
      forceResyncRecurring && isWeeklyRecurringEvent(ev);
    const isActive = ev.completed === 0 || isWeeklyRecurringEvent(ev);
    if (isActive && (!ev.notification_id || needsWeeklyUpgrade)) {
      const id = await scheduleEventReminder(ev);
      if (id) scheduled += 1;
    }
  }
  return scheduled;
}

export async function clearAppBadge(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await setBadgeCountAsync(0);
  } catch {
    // Some Android launchers do not support programmatic badge counts
  }
}
