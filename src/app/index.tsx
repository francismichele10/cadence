import * as Linking from 'expo-linking';
import {
  NotificationResponse,
  addNotificationResponseReceivedListener,
  getLastNotificationResponseAsync,
} from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { useShareIntentContext } from 'expo-share-intent';
import * as SplashScreen from 'expo-splash-screen';
import { useUpdates } from 'expo-updates';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EventDetailModal } from '@/components/michele/EventDetailModal';
import { HeaderBar } from '@/components/michele/HeaderBar';
import { HeroBanner } from '@/components/michele/HeroBanner';
import { HomeSkeleton } from '@/components/michele/HomeSkeleton';
import { OpeningScreen } from '@/components/michele/OpeningScreen';
import { PlanGrid } from '@/components/michele/PlanGrid';
import {
  ProfileHubModal,
  ProfileTab,
  QuickEventFormInput,
} from '@/components/michele/ProfileHubModal';
import { UpNextStrip } from '@/components/michele/UpNextStrip';
import { UpdateRequiredModal } from '@/components/michele/UpdateRequiredModal';
import { WeekDateStrip } from '@/components/michele/WeekDateStrip';
import { useAppTheme } from '@/constants/palette';
import {
  addMemoryNote,
  clearMemoryNotes,
  deleteAllDocumentImportedEvents,
  deleteEvent,
  deleteEventsFromDocumentName,
  getAllDocuments,
  getAllEvents,
  getMemoryNotes,
  initDatabase,
  insertDocument,
  insertEvent,
  updateDocumentResult,
  updateEvent,
} from '@/db/database';
import {
  UpdateInstallStage,
  applyDownloadedUpdate,
  checkUpdateAvailable,
  downloadUpdateBundle,
} from '@/services/appUpdater';
import {
  PickedSyllabusFile,
  isSupportedDocument,
  pickAndReadDocument,
  readDocumentFromUri,
} from '@/services/documentParser';
import {
  cancelEventReminder,
  clearAppBadge,
  initializeNotifications,
  scheduleEventReminder,
  syncAllUpcomingReminders,
} from '@/services/notifications';
import { runOfflineScheduleCommand } from '@/services/offlineAssistant';
import { extractScheduleOffline } from '@/services/offlineDocumentExtractor';
import {
  getStoredUsername,
  saveStoredUsername,
} from '@/services/userProfile';
import { DocumentRecord, MemoryNote, ScheduleEvent } from '@/types/michele';
import {
  getWeekStripDates,
  isWeeklyRecurringEvent,
  projectEventToDateKey,
  toLocalDateKey,
} from '@/utils/date';

const WEEKLY_NOTIF_MIGRATION_KEY = 'cadence_weekly_notif_v1';

export default function MicheleHomeScreen() {
  const { palette } = useAppTheme();
  const [ready, setReady] = useState(false);
  const [launchPhase, setLaunchPhase] = useState<
    'splash' | 'skeleton' | 'home'
  >('splash');
  const [username, setUsername] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [allEvents, setAllEvents] = useState<ScheduleEvent[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [memoryNotes, setMemoryNotes] = useState<MemoryNote[]>([]);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() =>
    toLocalDateKey(new Date())
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [profileOpen, setProfileOpen] = useState(false);
  const [profileInitialTab, setProfileInitialTab] =
    useState<ProfileTab>('upload');
  const [activeEvent, setActiveEvent] = useState<ScheduleEvent | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docStatusMsg, setDocStatusMsg] = useState<string | null>(null);
  const [assistantLoading, setAssistantLoading] = useState(false);
  const { isUpdatePending } = useUpdates();
  const [downloadedUpdateReady, setDownloadedUpdateReady] = useState(false);
  const [updateStage, setUpdateStage] = useState<UpdateInstallStage>('idle');
  const [updateError, setUpdateError] = useState<string | null>(null);

  const { hasShareIntent, shareIntent, resetShareIntent } =
    useShareIntentContext();
  const incomingUrl = Linking.useLinkingURL();
  const handledUrlRef = useRef<string | null>(null);
  const handledNotifRef = useRef<string | null>(null);
  const launchTimersRef = useRef<{
    splash?: ReturnType<typeof setTimeout>;
    skeleton?: ReturnType<typeof setTimeout>;
  }>({});
  const skipLaunchAnimationRef = useRef(false);

  const cancelLaunchTimers = useCallback(() => {
    skipLaunchAnimationRef.current = true;
    if (launchTimersRef.current.splash) {
      clearTimeout(launchTimersRef.current.splash);
      launchTimersRef.current.splash = undefined;
    }
    if (launchTimersRef.current.skeleton) {
      clearTimeout(launchTimersRef.current.skeleton);
      launchTimersRef.current.skeleton = undefined;
    }
  }, []);

  const weekDays = useMemo(() => getWeekStripDates(new Date()), []);

  const loadData = useCallback(async () => {
    const [events, docs, notes] = await Promise.all([
      getAllEvents(),
      getAllDocuments(),
      getMemoryNotes(25),
    ]);
    setAllEvents(events);
    setDocuments(docs);
    setMemoryNotes(notes);
    setNowMs(Date.now());
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let mounted = true;
    const timers = launchTimersRef.current;

    (async () => {
      await initDatabase();
      const [events, savedName] = await Promise.all([
        getAllEvents(),
        getStoredUsername(),
      ]);
      if (savedName) {
        await initializeNotifications();
        let needsWeeklySync = false;
        if (Platform.OS !== 'web') {
          try {
            const migrated = await SecureStore.getItemAsync(
              WEEKLY_NOTIF_MIGRATION_KEY
            );
            if (!migrated) {
              needsWeeklySync = true;
            }
          } catch {
            // Ignore SecureStore read errors
          }
        }
        await syncAllUpcomingReminders(events, needsWeeklySync);
        if (needsWeeklySync) {
          try {
            await SecureStore.setItemAsync(WEEKLY_NOTIF_MIGRATION_KEY, '1');
          } catch {
            // Ignore SecureStore write errors
          }
        }
      }
      if (mounted) {
        setUsername(savedName);
        await loadData();
        setReady(true);
        SplashScreen.hideAsync().catch(() => {});
        if (savedName && !skipLaunchAnimationRef.current) {
          // Returning user: 3s brand splash -> 2s page skeleton -> full homepage
          timers.splash = setTimeout(() => {
            if (!mounted || skipLaunchAnimationRef.current) return;
            setLaunchPhase('skeleton');
            timers.skeleton = setTimeout(() => {
              if (mounted && !skipLaunchAnimationRef.current) {
                setLaunchPhase('home');
              }
            }, 2000);
          }, 3000);
        }
      }
    })();
    return () => {
      mounted = false;
      if (timers.splash) clearTimeout(timers.splash);
      if (timers.skeleton) clearTimeout(timers.skeleton);
    };
  }, [loadData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  const { currentEvent, nextUpcomingEvent } = useMemo(() => {
    let active: ScheduleEvent | null = null;
    let next: ScheduleEvent | null = null;
    const todayKey = toLocalDateKey(new Date(nowMs));

    const projectedWeek: ScheduleEvent[] = [];
    for (const day of weekDays) {
      for (const ev of allEvents) {
        const projected = projectEventToDateKey(ev, day.isoDate);
        if (projected && projected.completed !== 1) {
          projectedWeek.push(projected);
        }
      }
    }
    projectedWeek.sort(
      (a, b) => new Date(a.start_iso).getTime() - new Date(b.start_iso).getTime()
    );

    for (const ev of projectedWeek) {
      const startMs = new Date(ev.start_iso).getTime();
      const endMs = ev.end_iso
        ? new Date(ev.end_iso).getTime()
        : startMs + 60 * 60 * 1000;

      if (
        toLocalDateKey(new Date(ev.start_iso)) === todayKey &&
        startMs <= nowMs &&
        nowMs <= endMs &&
        !active
      ) {
        active = ev;
      } else if (startMs > nowMs && !next) {
        next = ev;
      }
    }

    return { currentEvent: active, nextUpcomingEvent: next };
  }, [allEvents, weekDays, nowMs]);

  const totalArmedReminders = useMemo(() => {
    let count = 0;
    for (const day of weekDays) {
      for (const ev of allEvents) {
        if (!ev.notification_id) continue;
        const projected = projectEventToDateKey(ev, day.isoDate);
        if (!projected || projected.completed === 1) continue;
        const startMs = new Date(projected.start_iso).getTime();
        const endMs = projected.end_iso
          ? new Date(projected.end_iso).getTime()
          : startMs;
        const finishMs = projected.event_type === 'reminder' ? startMs : endMs;
        if (finishMs > nowMs) {
          count += 1;
        }
      }
    }
    return count;
  }, [allEvents, weekDays, nowMs]);

  const selectedDayNextLessons = useMemo(() => {
    const projected: ScheduleEvent[] = [];
    for (const ev of allEvents) {
      const item = projectEventToDateKey(ev, selectedDateKey);
      if (item && (!currentEvent || item.id !== currentEvent.id)) {
        projected.push(item);
      }
    }
    projected.sort(
      (a, b) => new Date(a.start_iso).getTime() - new Date(b.start_iso).getTime()
    );
    return projected;
  }, [allEvents, selectedDateKey, currentEvent]);

  const eventCountsByDate = useMemo(() => {
    const map: Record<string, number> = {};
    for (const day of weekDays) {
      let count = 0;
      for (const ev of allEvents) {
        if (projectEventToDateKey(ev, day.isoDate)) {
          count += 1;
        }
      }
      if (count > 0) {
        map[day.isoDate] = count;
      }
    }
    return map;
  }, [allEvents, weekDays]);

  // Assign each schedule/task a unique color index (0..6) by creation order; repeats only after 7 items
  const colorIndexById = useMemo(() => {
    const sortedById = [...allEvents].sort((a, b) => a.id - b.id);
    const map: Record<number, number> = {};
    sortedById.forEach((ev, idx) => {
      map[ev.id] = idx;
    });
    return map;
  }, [allEvents]);

  const planSectionTitle = useMemo(() => {
    const todayKey = toLocalDateKey(new Date());
    if (selectedDateKey === todayKey) return "Today's Plan";
    const match = weekDays.find((d) => d.isoDate === selectedDateKey);
    return match ? `${match.dayLabel}'s Plan` : "Today's Plan";
  }, [selectedDateKey, weekDays]);

  const confirmImportModeIfNeeded = useCallback(
    async (
      picked: PickedSyllabusFile
    ): Promise<'same_file' | 'replace_all_docs' | 'append' | null> => {
      const hasImportedEvents = allEvents.some(
        (ev) => ev.document_id !== null
      );
      if (!hasImportedEvents) {
        return 'same_file';
      }

      return new Promise((resolve) => {
        Alert.alert(
          'Existing Timetable Found',
          `You already have classes from a previous timetable. Replace them with "${picked.name}", or add these alongside your current schedule?`,
          [
            {
              text: 'Cancel',
              style: 'cancel',
              onPress: () => resolve(null),
            },
            {
              text: 'Add to Schedule',
              onPress: () => resolve('append'),
            },
            {
              text: 'Replace Previous',
              style: 'destructive',
              onPress: () => resolve('replace_all_docs'),
            },
          ],
          { cancelable: true, onDismiss: () => resolve(null) }
        );
      });
    },
    [allEvents]
  );

  const processPickedTimetable = useCallback(
    async (
      picked: PickedSyllabusFile,
      sourceLabel: string,
      replaceMode: 'same_file' | 'replace_all_docs' | 'append' = 'same_file'
    ) => {
      setUploadingDoc(true);
      setDocStatusMsg(`Reading "${picked.name}" offline...`);

      const docRow = await insertDocument({
        name: picked.name,
        mime_type: picked.mimeType,
        uri: picked.uri,
        size_bytes: picked.sizeBytes,
      });

      try {
        const extracted = extractScheduleOffline(picked);
        if (replaceMode === 'replace_all_docs') {
          const oldNotifIds = await deleteAllDocumentImportedEvents();
          await Promise.all(oldNotifIds.map((id) => cancelEventReminder(id)));
        } else if (replaceMode === 'same_file') {
          const oldNotifIds = await deleteEventsFromDocumentName(picked.name);
          await Promise.all(oldNotifIds.map((id) => cancelEventReminder(id)));
        }

        const notifSetup = await initializeNotifications();
        const createdEvents: ScheduleEvent[] = [];

        for (const item of extracted.events) {
          const created = await insertEvent({
            ...item,
            document_id: docRow.id,
          });
          createdEvents.push(created);
        }

        await Promise.all(
          createdEvents.map((ev) =>
            scheduleEventReminder(ev, undefined, notifSetup)
          )
        );
        const addedCount = createdEvents.length;

        await updateDocumentResult(
          docRow.id,
          'processed',
          extracted.summary,
          addedCount
        );
        await addMemoryNote(
          'assistant',
          `${sourceLabel} "${picked.name}": arranged ${addedCount} classes and armed reminders.`,
          null,
          'document_extracted'
        );

        setDocStatusMsg(
          `Added ${addedCount} schedule items from "${picked.name}".`
        );
        await loadData();
        return addedCount;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Document extraction failed.';
        await updateDocumentResult(docRow.id, 'failed', message, 0);
        setDocStatusMsg(message);
        await loadData();
        return 0;
      } finally {
        setUploadingDoc(false);
      }
    },
    [loadData]
  );

  const handleUploadSyllabus = async () => {
    try {
      const picked = await pickAndReadDocument();
      if (!picked) return;
      const mode = await confirmImportModeIfNeeded(picked);
      if (!mode) return;
      await processPickedTimetable(picked, 'Parsed', mode);
    } catch (err) {
      Alert.alert(
        'Document Picker Error',
        err instanceof Error ? err.message : 'Could not open file picker.'
      );
    }
  };

  // Handle files shared to Cadence from WhatsApp, File Manager, etc.
  useEffect(() => {
    if (!ready || !username || !hasShareIntent) return;
    const files = shareIntent.files;
    if (!files || files.length === 0) {
      resetShareIntent();
      return;
    }

    const sharedFile = files[0];
    let cancelled = false;
    (async () => {
      try {
        const picked = await readDocumentFromUri({
          uri: sharedFile.path,
          name: sharedFile.fileName,
          mimeType: sharedFile.mimeType,
          sizeBytes: sharedFile.size,
        });
        if (cancelled) return;
        if (!isSupportedDocument(picked.name, picked.mimeType)) {
          Alert.alert(
            'Unsupported File',
            'Please share only a Word (.docx/.doc), PDF (.pdf), or Excel (.xlsx/.xls) timetable.'
          );
          return;
        }
        const mode = await confirmImportModeIfNeeded(picked);
        if (cancelled || !mode) return;
        const count = await processPickedTimetable(
          picked,
          'Imported shared',
          mode
        );
        setLaunchPhase('home');
        Alert.alert(
          'Timetable Imported',
          `Cadence arranged ${count} schedule item${count === 1 ? '' : 's'} from "${picked.name}".`
        );
      } catch (err) {
        if (!cancelled) {
          Alert.alert(
            'Import Error',
            err instanceof Error
              ? err.message
              : 'Could not read the shared file.'
          );
        }
      } finally {
        resetShareIntent();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    ready,
    username,
    hasShareIntent,
    shareIntent,
    resetShareIntent,
    confirmImportModeIfNeeded,
    processPickedTimetable,
  ]);

  // Handle "Open With Cadence" content:// or file:// URLs from File Manager
  useEffect(() => {
    if (!ready || !username || !incomingUrl) return;
    if (
      (!incomingUrl.startsWith('content://') &&
        !incomingUrl.startsWith('file://')) ||
      handledUrlRef.current === incomingUrl
    ) {
      return;
    }
    handledUrlRef.current = incomingUrl;

    const guessedName =
      decodeURIComponent(incomingUrl).split('/').pop() || 'timetable';

    (async () => {
      try {
        const picked = await readDocumentFromUri({
          uri: incomingUrl,
          name: guessedName,
        });
        if (!isSupportedDocument(picked.name, picked.mimeType)) {
          Alert.alert(
            'Unsupported File',
            'Cadence supports Word (.docx/.doc), PDF (.pdf), and Excel (.xlsx/.xls) timetables.'
          );
          return;
        }
        const mode = await confirmImportModeIfNeeded(picked);
        if (!mode) return;
        const count = await processPickedTimetable(picked, 'Opened', mode);
        setLaunchPhase('home');
        Alert.alert(
          'Timetable Imported',
          `Cadence arranged ${count} schedule item${count === 1 ? '' : 's'} from "${picked.name}".`
        );
      } catch (err) {
        Alert.alert(
          'Import Error',
          err instanceof Error ? err.message : 'Could not open this timetable.'
        );
      }
    })();
  }, [
    ready,
    username,
    incomingUrl,
    confirmImportModeIfNeeded,
    processPickedTimetable,
  ]);

  // Open the tapped class/reminder directly when user taps a Cadence notification
  const openNotificationEvent = useCallback(
    (response: NotificationResponse | null) => {
      if (!response) return;
      const reqId = response.notification.request.identifier;
      if (handledNotifRef.current === reqId) return;

      const rawId = response.notification.request.content.data?.eventId;
      const eventId = typeof rawId === 'number' ? rawId : Number(rawId);
      if (!Number.isFinite(eventId)) return;

      const matched = allEvents.find((ev) => ev.id === eventId);
      if (!matched) return;

      handledNotifRef.current = reqId;
      cancelLaunchTimers();
      setLaunchPhase('home');

      if (isWeeklyRecurringEvent(matched)) {
        const matchedDay = new Date(matched.start_iso).getDay();
        const targetDay =
          weekDays.find((d) => d.date.getDay() === matchedDay)?.isoDate ??
          toLocalDateKey(new Date());
        const projected = projectEventToDateKey(matched, targetDay) ?? matched;
        setSelectedDateKey(targetDay);
        setActiveEvent(projected);
      } else {
        setSelectedDateKey(toLocalDateKey(new Date(matched.start_iso)));
        setActiveEvent(matched);
      }
    },
    [allEvents, weekDays, cancelLaunchTimers]
  );

  useEffect(() => {
    if (!ready || !username || Platform.OS === 'web') return;

    getLastNotificationResponseAsync()
      .then((res) => openNotificationEvent(res))
      .catch(() => {});

    const sub = addNotificationResponseReceivedListener((res) => {
      openNotificationEvent(res);
    });
    return () => sub.remove();
  }, [ready, username, openNotificationEvent]);

  // Check for OTA updates without auto-downloading; block entry until the user downloads & installs
  useEffect(() => {
    let active = true;
    const runCheck = async () => {
      const hasUpdate = await checkUpdateAvailable();
      if (active && hasUpdate) {
        setDownloadedUpdateReady(true);
      }
    };

    runCheck();
    void clearAppBadge();
    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        runCheck();
        void clearAppBadge();
      }
    });

    return () => {
      active = false;
      appStateSub.remove();
    };
  }, []);

  const handleRestartAfterUpdate = async () => {
    try {
      await applyDownloadedUpdate();
    } catch (err) {
      setUpdateError(
        err instanceof Error
          ? err.message
          : 'Could not restart to apply the update. Please reopen Cadence.'
      );
    }
  };

  const handleInstallUpdate = async () => {
    setUpdateStage('downloading');
    setUpdateError(null);
    try {
      await downloadUpdateBundle(isUpdatePending);
      setUpdateStage('installing');
      await new Promise((resolve) => setTimeout(resolve, 750));
      setUpdateStage('installed');
    } catch (err) {
      setUpdateError(
        err instanceof Error
          ? err.message
          : 'Could not download the update. Please check your internet connection and try again.'
      );
      setUpdateStage('idle');
    }
  };

  const handleUpdateText = async (text: string): Promise<string> => {
    setAssistantLoading(true);
    try {
      const offlineRes = await runOfflineScheduleCommand(text);
      await loadData();
      return offlineRes.replyText;
    } finally {
      setAssistantLoading(false);
    }
  };

  const handleQuickAddEvent = async (
    input: QuickEventFormInput
  ): Promise<string> => {
    const start = new Date();
    start.setDate(start.getDate() + input.dayOffset);
    start.setHours(input.startHour24, input.startMinute, 0, 0);
    const end = new Date(start);
    end.setHours(input.endHour24, input.endMinute, 0, 0);
    if (end <= start) {
      end.setTime(start.getTime() + 60 * 60 * 1000);
    }

    const isClass = input.entryKind === 'class';
    const created = await insertEvent({
      title: input.title,
      lecturer: isClass && input.lecturer ? input.lecturer : null,
      event_type: isClass ? 'class' : 'reminder',
      priority: isClass ? 'High' : 'Medium',
      start_iso: start.toISOString(),
      end_iso: end.toISOString(),
      is_virtual: isClass ? input.isVirtual : false,
      location: isClass
        ? input.isVirtual
          ? 'Virtual'
          : input.location || 'On Campus'
        : 'Reminder',
    });
    await scheduleEventReminder(created, isClass ? undefined : 0);
    const msg = `Added ${isClass ? 'class' : 'reminder'} "${created.title}" (${created.priority} priority).`;
    await addMemoryNote('system', msg, created.id, 'schedule_created');
    await loadData();
    return msg;
  };

  const handleClearHistory = async () => {
    await clearMemoryNotes();
    await loadData();
  };

  const handleCompleteOnboarding = async (chosenName: string) => {
    const saved = await saveStoredUsername(chosenName);
    setUsername(saved);
    setLaunchPhase('home');
  };

  const handleUpdateUsername = async (nextName: string) => {
    const saved = await saveStoredUsername(nextName);
    setUsername(saved);
  };

  const handleToggleVirtual = async (event: ScheduleEvent) => {
    const nextVirtual = event.is_virtual !== 1;
    const restoredLocation =
      event.location && event.location.toLowerCase() !== 'virtual'
        ? event.location
        : 'On Campus';

    const updated = await updateEvent(event.id, {
      is_virtual: nextVirtual,
      location: restoredLocation,
    });
    if (updated) {
      await scheduleEventReminder(updated);
      await addMemoryNote(
        'system',
        `Switched "${updated.title}" to ${nextVirtual ? 'Virtual' : 'In-Person'}.`,
        updated.id,
        'schedule_updated'
      );
      setActiveEvent(updated);
      await loadData();
    }
  };

  const handleUpdateLocation = async (
    event: ScheduleEvent,
    newLocation: string
  ) => {
    const updated = await updateEvent(event.id, { location: newLocation });
    if (updated) {
      await scheduleEventReminder(updated);
      await addMemoryNote(
        'system',
        `Updated room for "${updated.title}" to ${newLocation}.`,
        updated.id,
        'schedule_updated'
      );
      setActiveEvent(updated);
      await loadData();
    }
  };

  const handleToggleComplete = async (event: ScheduleEvent) => {
    const recurring = isWeeklyRecurringEvent(event);
    const nextCompleted = event.completed !== 1;
    const occurrenceDateKey = toLocalDateKey(new Date(event.start_iso));

    if (!recurring && nextCompleted) {
      await cancelEventReminder(event.notification_id);
    }
    const updated = await updateEvent(event.id, {
      completed: nextCompleted,
      completed_date: recurring && nextCompleted ? occurrenceDateKey : null,
    });
    if (updated) {
      if (recurring) {
        if (!updated.notification_id) {
          await scheduleEventReminder(updated);
        }
      } else if (!nextCompleted) {
        await scheduleEventReminder(updated);
      }
      await addMemoryNote(
        'system',
        `${nextCompleted ? 'Completed' : 'Reopened'} "${updated.title}".`,
        updated.id,
        'schedule_completed'
      );
      setActiveEvent(null);
      await loadData();
    }
  };

  const handleDeleteEvent = async (event: ScheduleEvent) => {
    await cancelEventReminder(event.notification_id);
    await deleteEvent(event.id);
    await addMemoryNote(
      'system',
      `Removed "${event.title}" from your schedule.`,
      null,
      'schedule_deleted'
    );
    setActiveEvent(null);
    await loadData();
  };

  if (!ready) {
    return (
      <OpeningScreen brandSplashOnly onComplete={handleCompleteOnboarding} />
    );
  }

  if (!username) {
    return <OpeningScreen onComplete={handleCompleteOnboarding} />;
  }

  if (launchPhase === 'splash') {
    return (
      <OpeningScreen brandSplashOnly onComplete={handleCompleteOnboarding} />
    );
  }

  if (launchPhase === 'skeleton') {
    return <HomeSkeleton />;
  }

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: palette.canvas }]}
      edges={['top', 'left', 'right', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }>
        <HeaderBar
          username={username}
          nowMs={nowMs}
          onPressProfile={() => {
            setProfileInitialTab('upload');
            setProfileOpen(true);
          }}
          onPressToday={() => setSelectedDateKey(toLocalDateKey(new Date()))}
        />

        <HeroBanner
          nowMs={nowMs}
          currentEvent={currentEvent}
          nextUpcomingEvent={nextUpcomingEvent}
          onPressHero={(ev) => {
            if (ev) {
              setSelectedDateKey(toLocalDateKey(new Date(ev.start_iso)));
              setActiveEvent(ev);
            } else {
              setProfileInitialTab('update');
              setProfileOpen(true);
            }
          }}
        />

        <WeekDateStrip
          days={weekDays}
          selectedDateKey={selectedDateKey}
          eventCountsByDate={eventCountsByDate}
          onSelectDate={setSelectedDateKey}
        />

        <PlanGrid
          events={selectedDayNextLessons}
          colorIndexById={colorIndexById}
          sectionTitle={planSectionTitle}
          selectedDateKey={selectedDateKey}
          onPressEvent={(ev) => setActiveEvent(ev)}
        />

        <UpNextStrip
          nextUpcomingEvent={nextUpcomingEvent}
          totalArmedReminders={totalArmedReminders}
          onPressNextEvent={(ev) => {
            setSelectedDateKey(toLocalDateKey(new Date(ev.start_iso)));
            setActiveEvent(ev);
          }}
          onPressOpenUpdate={() => {
            setProfileInitialTab('update');
            setProfileOpen(true);
          }}
        />

        <View style={styles.bottomSpacer} />
      </ScrollView>

      <ProfileHubModal
        visible={profileOpen}
        username={username}
        activeTab={profileInitialTab}
        onChangeTab={setProfileInitialTab}
        documents={documents}
        notes={memoryNotes}
        uploadingDoc={uploadingDoc}
        docStatusMsg={docStatusMsg}
        assistantLoading={assistantLoading}
        onClose={() => setProfileOpen(false)}
        onPickAndUpload={handleUploadSyllabus}
        onSendUpdateText={handleUpdateText}
        onQuickAddEvent={handleQuickAddEvent}
        onClearHistory={handleClearHistory}
        onUpdateUsername={handleUpdateUsername}
      />

      <EventDetailModal
        event={activeEvent}
        onClose={() => setActiveEvent(null)}
        onToggleVirtual={handleToggleVirtual}
        onUpdateLocation={handleUpdateLocation}
        onToggleComplete={handleToggleComplete}
        onDelete={handleDeleteEvent}
      />

      <UpdateRequiredModal
        visible={isUpdatePending || downloadedUpdateReady}
        stage={updateStage}
        errorMsg={updateError}
        onDownload={handleInstallUpdate}
        onRestart={handleRestartAfterUpdate}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    gap: 18,
  },
  bottomSpacer: {
    height: 24,
  },
});
