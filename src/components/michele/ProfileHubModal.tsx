import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CardRadii, useAppTheme } from '@/constants/palette';
import {
  HIGH_IMPORTANCE_CHANNEL_ID,
  initializeNotifications,
} from '@/services/notifications';
import { parseCustomClockTime } from '@/services/offlineAssistant';
import { getUsernameInitials } from '@/services/userProfile';
import { DocumentRecord, MemoryNote } from '@/types/michele';
import { formatShortDate, formatTimeWithMeridiem } from '@/utils/date';

export type ProfileTab = 'upload' | 'update' | 'settings';

export interface QuickEventFormInput {
  entryKind: 'class' | 'reminder';
  title: string;
  lecturer: string;
  location: string;
  dayOffset: number;
  startHour24: number;
  startMinute: number;
  endHour24: number;
  endMinute: number;
  isVirtual: boolean;
}

interface ProfileHubModalProps {
  visible: boolean;
  username: string;
  activeTab: ProfileTab;
  onChangeTab: (tab: ProfileTab) => void;
  documents: DocumentRecord[];
  notes: MemoryNote[];
  uploadingDoc: boolean;
  docStatusMsg: string | null;
  assistantLoading: boolean;
  onClose: () => void;
  onPickAndUpload: () => void;
  onSendUpdateText: (text: string) => Promise<string>;
  onQuickAddEvent: (input: QuickEventFormInput) => Promise<string>;
  onClearHistory: () => Promise<void>;
  onUpdateUsername: (nextName: string) => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ProfileHubModal({
  visible,
  username,
  activeTab,
  onChangeTab,
  documents,
  notes,
  uploadingDoc,
  docStatusMsg,
  assistantLoading,
  onClose,
  onPickAndUpload,
  onSendUpdateText,
  onQuickAddEvent,
  onClearHistory,
  onUpdateUsername,
}: ProfileHubModalProps) {
  const { isDark, palette } = useAppTheme();
  const [updateText, setUpdateText] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [entryKind, setEntryKind] = useState<'class' | 'reminder'>('class');
  const [formTitle, setFormTitle] = useState('');
  const [formLecturer, setFormLecturer] = useState('');
  const [formLocation, setFormLocation] = useState('');
  const [formDayOffset, setFormDayOffset] = useState<number>(0);
  const [startClock, setStartClock] = useState('7:00');
  const [startAmPm, setStartAmPm] = useState<'AM' | 'PM'>('AM');
  const [endClock, setEndClock] = useState('9:00');
  const [endAmPm, setEndAmPm] = useState<'AM' | 'PM'>('AM');
  const [formVirtual, setFormVirtual] = useState(false);

  const [usernameInput, setUsernameInput] = useState(username);
  const [settingsFeedback, setSettingsFeedback] = useState<string | null>(null);
  const [notifStatus, setNotifStatus] = useState<string>('Checking...');
  const [updateFeedback, setUpdateFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    (async () => {
      const status = await initializeNotifications();
      if (cancelled) return;
      setUsernameInput(username);
      setShowAddForm(false);
      setSettingsFeedback(null);
      setUpdateFeedback(null);
      setNotifStatus(
        status.granted
          ? status.channelConfigured
            ? `Enabled (${HIGH_IMPORTANCE_CHANNEL_ID})`
            : 'Enabled (Local Reminders)'
          : 'Permission not granted'
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, username]);

  const handleSubmitUpdate = async () => {
    const trimmed = updateText.trim();
    if (!trimmed || assistantLoading) return;
    Keyboard.dismiss();
    setUpdateText('');
    const resultMsg = await onSendUpdateText(trimmed);
    setUpdateFeedback(resultMsg);
  };

  const handleSubmitQuickAdd = async () => {
    const trimmed = formTitle.trim();
    if (!trimmed || assistantLoading) return;
    const parsedStart = parseCustomClockTime(
      `${startClock.trim()} ${startAmPm}`
    ) ?? { hour: 9, minute: 0 };
    const parsedEnd = parseCustomClockTime(
      `${endClock.trim()} ${endAmPm}`
    ) ?? { hour: (parsedStart.hour + 1) % 24, minute: parsedStart.minute };

    Keyboard.dismiss();
    setFormTitle('');
    setFormLecturer('');
    setFormLocation('');
    const resultMsg = await onQuickAddEvent({
      entryKind,
      title: trimmed,
      lecturer: entryKind === 'class' ? formLecturer.trim() : '',
      location:
        entryKind === 'class' && !formVirtual ? formLocation.trim() : '',
      dayOffset: formDayOffset,
      startHour24: parsedStart.hour,
      startMinute: parsedStart.minute,
      endHour24: parsedEnd.hour,
      endMinute: parsedEnd.minute,
      isVirtual: entryKind === 'class' ? formVirtual : false,
    });
    setUpdateFeedback(resultMsg);
  };

  const handleClear = async () => {
    await onClearHistory();
    setUpdateFeedback('Update history cleared.');
  };

  const handleSaveUsername = async () => {
    const trimmed = usernameInput.trim();
    if (!trimmed) return;
    Keyboard.dismiss();
    await onUpdateUsername(trimmed);
    setSettingsFeedback(`Username updated to "${trimmed}".`);
  };

  const changeLog = notes.filter((n) => n.role !== 'user');

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}>
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: palette.canvas }]}>
        {/* Profile Header */}
        <View style={styles.header}>
          <View style={styles.profileRow}>
            <View
              style={[
                styles.avatar,
                { backgroundColor: isDark ? '#2C3330' : '#252A27' },
              ]}>
              <Text style={styles.avatarText}>
                {getUsernameInitials(username)}
              </Text>
            </View>
            <View>
              <Text style={[styles.profileName, { color: palette.ink }]}>
                {username}
              </Text>
              <Text style={[styles.profileSub, { color: palette.inkMuted }]}>
                Cadence • Offline Academic Planner
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={onClose}
            style={[
              styles.closeBtn,
              { backgroundColor: palette.surfaceSoft },
            ]}>
            <Ionicons name="close" size={20} color={palette.ink} />
          </TouchableOpacity>
        </View>

        {/* Segmented Tabs: Upload | Update | Settings */}
        <View style={[styles.tabBar, { borderBottomColor: palette.border }]}>
          {(
            [
              { key: 'upload', label: 'Upload', icon: 'cloud-upload-outline' },
              { key: 'update', label: 'Update', icon: 'create-outline' },
              { key: 'settings', label: 'Settings', icon: 'settings-outline' },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                activeOpacity={0.8}
                onPress={() => onChangeTab(tab.key)}
                style={[
                  styles.tabPill,
                  {
                    backgroundColor: isActive
                      ? palette.activePill
                      : palette.surfaceSoft,
                  },
                ]}>
                <Ionicons
                  name={tab.icon}
                  size={15}
                  color={isActive ? palette.activePillText : palette.inkMuted}
                />
                <Text
                  style={[
                    styles.tabLabel,
                    {
                      color: isActive
                        ? palette.activePillText
                        : palette.inkMuted,
                    },
                  ]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}>
          <ScrollView
            contentContainerStyle={[
              styles.content,
              { backgroundColor: palette.canvas },
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive">
          {activeTab === 'upload' && (
            <>
              <View
                style={[
                  styles.noticeBox,
                  {
                    backgroundColor: palette.surfaceSoft,
                    borderColor: palette.border,
                  },
                ]}>
                <Ionicons
                  name="information-circle-outline"
                  size={18}
                  color={palette.ink}
                />
                <Text style={[styles.noticeText, { color: palette.inkSecondary }]}>
                  <Text style={[styles.noticeBold, { color: palette.ink }]}>
                    Timetable or Schedule Only:{' '}
                  </Text>
                  Please upload only your academic timetable or class schedule (.pdf, .docx, .doc, .xlsx, or .xls). Cadence automatically arranges your classes, lecturers, rooms, and reminders offline.
                </Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                disabled={uploadingDoc}
                onPress={onPickAndUpload}
                style={[
                  styles.uploadBanner,
                  { backgroundColor: palette.heroMint },
                ]}>
                <View
                  style={[
                    styles.uploadIconCircle,
                    { backgroundColor: palette.white },
                  ]}>
                  {uploadingDoc ? (
                    <ActivityIndicator color={palette.ink} />
                  ) : (
                    <Ionicons
                      name="cloud-upload-outline"
                      size={24}
                      color={palette.ink}
                    />
                  )}
                </View>
                <View style={styles.uploadMeta}>
                  <Text
                    style={[
                      styles.uploadTitle,
                      { color: palette.heroMintText },
                    ]}>
                    {uploadingDoc
                      ? 'Arranging Your Timetable...'
                      : 'Choose Timetable File'}
                  </Text>
                  <Text
                    style={[
                      styles.uploadSub,
                      { color: palette.heroMintSubtext },
                    ]}>
                    Tap to select a Word, PDF, or Excel timetable—or share one directly from WhatsApp or File Manager.
                  </Text>
                </View>
              </TouchableOpacity>

              {docStatusMsg && (
                <View
                  style={[
                    styles.statusBanner,
                    {
                      backgroundColor: palette.surfaceSoft,
                      borderColor: palette.border,
                    },
                  ]}>
                  <Text style={[styles.statusText, { color: palette.ink }]}>
                    {docStatusMsg}
                  </Text>
                </View>
              )}

              <Text style={[styles.sectionLabel, { color: palette.inkMuted }]}>
                Uploaded Timetables ({documents.length})
              </Text>

              {documents.length === 0 ? (
                <View
                  style={[
                    styles.emptyBox,
                    { backgroundColor: palette.surfaceSoft },
                  ]}>
                  <Text style={[styles.emptyText, { color: palette.inkMuted }]}>
                    No timetables uploaded yet. Tap &ldquo;Choose Timetable File&rdquo; above to get started.
                  </Text>
                </View>
              ) : (
                documents.map((doc) => (
                  <View
                    key={doc.id}
                    style={[
                      styles.docCard,
                      {
                        backgroundColor: palette.surfaceSoft,
                        borderColor: palette.border,
                      },
                    ]}>
                    <View style={styles.docTop}>
                      <Ionicons
                        name={
                          doc.mime_type.includes('pdf')
                            ? 'document-outline'
                            : 'document-text-outline'
                        }
                        size={19}
                        color={palette.ink}
                      />
                      <Text
                        numberOfLines={1}
                        style={[styles.docName, { color: palette.ink }]}>
                        {doc.name}
                      </Text>
                      <View
                        style={[
                          styles.statusPill,
                          {
                            backgroundColor:
                              doc.status === 'failed'
                                ? palette.coralCard
                                : palette.heroMint,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.statusPillText,
                            { color: palette.heroMintText },
                          ]}>
                          {doc.status}
                        </Text>
                      </View>
                    </View>
                    {doc.raw_summary && (
                      <Text
                        style={[
                          styles.docSummary,
                          { color: palette.inkSecondary },
                        ]}>
                        {doc.raw_summary}
                      </Text>
                    )}
                    <Text
                      style={[styles.docFooter, { color: palette.inkMuted }]}>
                      {formatBytes(doc.size_bytes)} • {doc.extracted_count}{' '}
                      classes • {formatShortDate(doc.created_at)}
                    </Text>
                  </View>
                ))
              )}
            </>
          )}

          {activeTab === 'update' && (
            <>
              {updateFeedback && (
                <View
                  style={[
                    styles.feedbackBanner,
                    { backgroundColor: palette.heroMint },
                  ]}>
                  <Ionicons
                    name="checkmark-circle"
                    size={18}
                    color={palette.success}
                  />
                  <Text
                    style={[
                      styles.feedbackText,
                      { color: palette.heroMintText },
                    ]}>
                    {updateFeedback}
                  </Text>
                </View>
              )}

              {/* Formal Schedule Updater Section */}
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: palette.surfaceSoft,
                    borderColor: palette.border,
                  },
                ]}>
                <Text style={[styles.cardTitle, { color: palette.ink }]}>
                  Schedule Updater
                </Text>
                <Text style={[styles.cardSub, { color: palette.inkMuted }]}>
                  e.g. &ldquo;Move Thursday Calculus to virtual&rdquo; or &ldquo;Remove Business Law&rdquo;.
                </Text>
                <TextInput
                  value={updateText}
                  onChangeText={setUpdateText}
                  onSubmitEditing={handleSubmitUpdate}
                  returnKeyType="done"
                  placeholder="Type update..."
                  placeholderTextColor={palette.inkSubtle}
                  editable={!assistantLoading}
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.white,
                      color: palette.ink,
                      borderColor: palette.border,
                    },
                  ]}
                />
                <TouchableOpacity
                  activeOpacity={0.85}
                  disabled={assistantLoading || updateText.trim().length === 0}
                  onPress={handleSubmitUpdate}
                  style={[
                    styles.saveBtn,
                    { backgroundColor: palette.activePill },
                    (assistantLoading || updateText.trim().length === 0) &&
                      styles.btnDisabled,
                  ]}>
                  {assistantLoading ? (
                    <ActivityIndicator
                      size="small"
                      color={palette.activePillText}
                    />
                  ) : (
                    <Text
                      style={[
                        styles.saveBtnText,
                        { color: palette.activePillText },
                      ]}>
                      Update Schedule
                    </Text>
                  )}
                </TouchableOpacity>
              </View>

              {/* Add New Schedule Button + Structured Form (collapsed by default) */}
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setShowAddForm(!showAddForm)}
                style={[
                  styles.outlineBtn,
                  {
                    backgroundColor: palette.surfaceSoft,
                    borderColor: palette.border,
                  },
                ]}>
                <Text
                  style={[
                    styles.outlineBtnText,
                    { color: palette.ink },
                  ]}>
                  {showAddForm ? '− Hide Add New Schedule' : '+ Add New Schedule'}
                </Text>
              </TouchableOpacity>

              {showAddForm && (
                <View
                  style={[
                    styles.card,
                    {
                      backgroundColor: palette.surfaceSoft,
                      borderColor: palette.border,
                    },
                  ]}>
                  <Text style={[styles.cardTitle, { color: palette.ink }]}>
                    Add New Schedule
                  </Text>
                  <Text style={[styles.cardSub, { color: palette.inkMuted }]}>
                    Classes are High priority automatically; Reminders/Tasks are Medium priority.
                  </Text>

                  <View style={styles.optionRow}>
                    {(
                      [
                        { key: 'class', label: 'Class / Schedule (High)' },
                        { key: 'reminder', label: 'Reminder / Task (Medium)' },
                      ] as const
                    ).map((opt) => {
                      const active = entryKind === opt.key;
                      return (
                        <TouchableOpacity
                          key={opt.key}
                          onPress={() => setEntryKind(opt.key)}
                          style={[
                            styles.optionChip,
                            {
                              backgroundColor: active
                                ? palette.activePill
                                : palette.white,
                              borderColor: active
                                ? palette.activePill
                                : palette.border,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.optionText,
                              {
                                color: active
                                  ? palette.activePillText
                                  : palette.inkSecondary,
                              },
                            ]}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Text style={[styles.fieldLabel, { color: palette.inkMuted }]}>
                    Course / Reminder Title
                  </Text>
                  <TextInput
                    value={formTitle}
                    onChangeText={setFormTitle}
                    placeholder="e.g. Introduction to IT"
                    placeholderTextColor={palette.inkSubtle}
                    style={[
                      styles.input,
                      {
                        backgroundColor: palette.white,
                        color: palette.ink,
                        borderColor: palette.border,
                      },
                    ]}
                  />

                  {entryKind === 'class' && (
                    <>
                      <Text
                        style={[styles.fieldLabel, { color: palette.inkMuted }]}>
                        Lecturer Name
                      </Text>
                      <TextInput
                        value={formLecturer}
                        onChangeText={setFormLecturer}
                        placeholder="e.g. Mr. Kofi"
                        placeholderTextColor={palette.inkSubtle}
                        style={[
                          styles.input,
                          {
                            backgroundColor: palette.white,
                            color: palette.ink,
                            borderColor: palette.border,
                          },
                        ]}
                      />
                    </>
                  )}

                  <Text style={[styles.fieldLabel, { color: palette.inkMuted }]}>
                    Day
                  </Text>
                  <View style={styles.optionRow}>
                    {(
                      [
                        { offset: 0, label: 'Today' },
                        { offset: 1, label: 'Tomorrow' },
                        { offset: 2, label: 'In 2 Days' },
                        { offset: 3, label: 'In 3 Days' },
                      ] as const
                    ).map((d) => {
                      const active = formDayOffset === d.offset;
                      return (
                        <TouchableOpacity
                          key={d.offset}
                          onPress={() => setFormDayOffset(d.offset)}
                          style={[
                            styles.optionChip,
                            {
                              backgroundColor: active
                                ? palette.activePill
                                : palette.white,
                              borderColor: active
                                ? palette.activePill
                                : palette.border,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.optionText,
                              {
                                color: active
                                  ? palette.activePillText
                                  : palette.inkSecondary,
                              },
                            ]}>
                            {d.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Text style={[styles.fieldLabel, { color: palette.inkMuted }]}>
                    Time Range
                  </Text>
                  <View style={styles.timeRow}>
                    <Text style={[styles.timeTag, { color: palette.inkMuted }]}>
                      Start
                    </Text>
                    <TextInput
                      value={startClock}
                      onChangeText={setStartClock}
                      placeholder="7:00"
                      placeholderTextColor={palette.inkSubtle}
                      style={[
                        styles.timeInput,
                        {
                          backgroundColor: palette.white,
                          color: palette.ink,
                          borderColor: palette.border,
                        },
                      ]}
                    />
                    {(['AM', 'PM'] as const).map((mer) => (
                      <TouchableOpacity
                        key={`start-${mer}`}
                        onPress={() => setStartAmPm(mer)}
                        style={[
                          styles.meridiemChip,
                          {
                            backgroundColor:
                              startAmPm === mer
                                ? palette.activePill
                                : palette.white,
                            borderColor:
                              startAmPm === mer
                                ? palette.activePill
                                : palette.border,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.optionText,
                            {
                              color:
                                startAmPm === mer
                                  ? palette.activePillText
                                  : palette.inkSecondary,
                            },
                          ]}>
                          {mer}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <View style={styles.timeRow}>
                    <Text style={[styles.timeTag, { color: palette.inkMuted }]}>
                      End
                    </Text>
                    <TextInput
                      value={endClock}
                      onChangeText={setEndClock}
                      placeholder="9:00"
                      placeholderTextColor={palette.inkSubtle}
                      style={[
                        styles.timeInput,
                        {
                          backgroundColor: palette.white,
                          color: palette.ink,
                          borderColor: palette.border,
                        },
                      ]}
                    />
                    {(['AM', 'PM'] as const).map((mer) => (
                      <TouchableOpacity
                        key={`end-${mer}`}
                        onPress={() => setEndAmPm(mer)}
                        style={[
                          styles.meridiemChip,
                          {
                            backgroundColor:
                              endAmPm === mer
                                ? palette.activePill
                                : palette.white,
                            borderColor:
                              endAmPm === mer
                                ? palette.activePill
                                : palette.border,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.optionText,
                            {
                              color:
                                endAmPm === mer
                                  ? palette.activePillText
                                  : palette.inkSecondary,
                            },
                          ]}>
                          {mer}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {entryKind === 'class' && (
                    <>
                      <Text
                        style={[styles.fieldLabel, { color: palette.inkMuted }]}>
                        Mode
                      </Text>
                      <View style={styles.optionRow}>
                        <TouchableOpacity
                          onPress={() => setFormVirtual(false)}
                          style={[
                            styles.optionChip,
                            {
                              backgroundColor: !formVirtual
                                ? palette.activePill
                                : palette.white,
                              borderColor: !formVirtual
                                ? palette.activePill
                                : palette.border,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.optionText,
                              {
                                color: !formVirtual
                                  ? palette.activePillText
                                  : palette.inkSecondary,
                              },
                            ]}>
                            In-Person
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => setFormVirtual(true)}
                          style={[
                            styles.optionChip,
                            {
                              backgroundColor: formVirtual
                                ? palette.activePill
                                : palette.white,
                              borderColor: formVirtual
                                ? palette.activePill
                                : palette.border,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.optionText,
                              {
                                color: formVirtual
                                  ? palette.activePillText
                                  : palette.inkSecondary,
                              },
                            ]}>
                            Virtual
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {!formVirtual && (
                        <>
                          <Text
                            style={[
                              styles.fieldLabel,
                              { color: palette.inkMuted },
                            ]}>
                            Class / Room
                          </Text>
                          <TextInput
                            value={formLocation}
                            onChangeText={setFormLocation}
                            placeholder="e.g. CLT 304 or BCPL 301"
                            placeholderTextColor={palette.inkSubtle}
                            style={[
                              styles.input,
                              {
                                backgroundColor: palette.white,
                                color: palette.ink,
                                borderColor: palette.border,
                              },
                            ]}
                          />
                        </>
                      )}
                    </>
                  )}

                  <TouchableOpacity
                    activeOpacity={0.85}
                    disabled={formTitle.trim().length === 0}
                    onPress={handleSubmitQuickAdd}
                    style={[
                      styles.saveBtn,
                      { backgroundColor: palette.activePill },
                      formTitle.trim().length === 0 && styles.btnDisabled,
                    ]}>
                    <Text
                      style={[
                        styles.saveBtnText,
                        { color: palette.activePillText },
                      ]}>
                      Save
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.historyHeader}>
                <Text style={[styles.sectionLabel, { color: palette.inkMuted }]}>
                  Recent Changes ({changeLog.length})
                </Text>
                {changeLog.length > 0 && (
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={handleClear}
                    style={[
                      styles.clearBtn,
                      {
                        backgroundColor: palette.surfaceSoft,
                        borderColor: palette.border,
                      },
                    ]}>
                    <Ionicons
                      name="trash-outline"
                      size={13}
                      color={palette.danger}
                    />
                    <Text
                      style={[styles.clearBtnText, { color: palette.danger }]}>
                      Clear History
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {changeLog.length === 0 ? (
                <View
                  style={[
                    styles.emptyBox,
                    { backgroundColor: palette.surfaceSoft },
                  ]}>
                  <Text style={[styles.emptyText, { color: palette.inkMuted }]}>
                    No recent schedule changes logged.
                  </Text>
                </View>
              ) : (
                changeLog.map((n) => (
                  <View
                    key={n.id}
                    style={[
                      styles.logRow,
                      {
                        backgroundColor: palette.surfaceSoft,
                        borderColor: palette.border,
                      },
                    ]}>
                    <View style={styles.logTop}>
                      <Text
                        style={[styles.logTime, { color: palette.inkMuted }]}>
                        {formatShortDate(n.created_at)} •{' '}
                        {formatTimeWithMeridiem(n.created_at)}
                      </Text>
                    </View>
                    <Text style={[styles.logContent, { color: palette.ink }]}>
                      {n.content}
                    </Text>
                  </View>
                ))
              )}
            </>
          )}

          {activeTab === 'settings' && (
            <>
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: palette.surfaceSoft,
                    borderColor: palette.border,
                  },
                ]}>
                <Text style={[styles.cardTitle, { color: palette.ink }]}>
                  Username
                </Text>
                <Text style={[styles.cardSub, { color: palette.inkMuted }]}>
                  Personalizes your greeting and profile badge across Cadence.
                </Text>
                <TextInput
                  value={usernameInput}
                  onChangeText={setUsernameInput}
                  onSubmitEditing={handleSaveUsername}
                  returnKeyType="done"
                  autoCapitalize="words"
                  placeholder="Enter your username"
                  placeholderTextColor={palette.inkSubtle}
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.white,
                      color: palette.ink,
                      borderColor: palette.border,
                    },
                  ]}
                />
                <TouchableOpacity
                  activeOpacity={0.85}
                  disabled={usernameInput.trim().length === 0}
                  onPress={handleSaveUsername}
                  style={[
                    styles.saveBtn,
                    { backgroundColor: palette.activePill },
                    usernameInput.trim().length === 0 && styles.btnDisabled,
                  ]}>
                  <Text
                    style={[
                      styles.saveBtnText,
                      { color: palette.activePillText },
                    ]}>
                    Save Username
                  </Text>
                </TouchableOpacity>
                {settingsFeedback && (
                  <Text style={[styles.toast, { color: palette.success }]}>
                    {settingsFeedback}
                  </Text>
                )}
              </View>

              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: palette.surfaceSoft,
                    borderColor: palette.border,
                  },
                ]}>
                <Text style={[styles.cardTitle, { color: palette.ink }]}>
                  Offline Storage & Local Reminders
                </Text>
                <Text style={[styles.cardSub, { color: palette.inkMuted }]}>
                  Database: Local SQLite stored offline on your phone.
                </Text>
                <Text style={[styles.cardSub, { color: palette.inkMuted }]}>
                  Notifications: {notifStatus}
                </Text>
              </View>

              <View style={styles.aboutFooter}>
                <Text style={[styles.aboutApp, { color: palette.ink }]}>
                  Cadence v1.0.2
                </Text>
                <Text style={[styles.aboutDev, { color: palette.inkMuted }]}>
                  Developed by Michele Technologies
                </Text>
              </View>
            </>
          )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  profileName: {
    fontSize: 17,
    fontWeight: '700',
  },
  profileSub: {
    fontSize: 12,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  tabPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: CardRadii.pill,
  },
  tabLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  content: {
    padding: 20,
    paddingBottom: 36,
    gap: 14,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
  },
  noticeText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
  },
  noticeBold: {
    fontWeight: '700',
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  feedbackText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  uploadBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: CardRadii.card,
    padding: 18,
  },
  uploadIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadMeta: {
    flex: 1,
  },
  uploadTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  uploadSub: {
    fontSize: 12.5,
    marginTop: 4,
    lineHeight: 17,
  },
  statusBanner: {
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '500',
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: CardRadii.pill,
    borderWidth: 1,
  },
  clearBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  emptyBox: {
    borderRadius: 18,
    padding: 18,
  },
  emptyText: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  docCard: {
    borderRadius: 18,
    padding: 15,
    gap: 8,
    borderWidth: 1,
  },
  docTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  docName: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '700',
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: CardRadii.pill,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  docSummary: {
    fontSize: 13,
    lineHeight: 18,
  },
  docFooter: {
    fontSize: 11.5,
  },
  card: {
    borderRadius: CardRadii.card,
    padding: 16,
    gap: 10,
    borderWidth: 1,
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  cardSub: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  input: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 13.5,
    borderWidth: 1,
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 2,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  timeTag: {
    width: 36,
    fontSize: 12,
    fontWeight: '700',
  },
  timeInput: {
    flex: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13.5,
    borderWidth: 1,
  },
  meridiemChip: {
    borderRadius: CardRadii.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
  },
  optionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionChip: {
    borderRadius: CardRadii.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
  },
  optionText: {
    fontSize: 12,
    fontWeight: '600',
  },
  saveBtn: {
    borderRadius: CardRadii.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  btnDisabled: {
    opacity: 0.45,
  },
  toast: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: CardRadii.pill,
    paddingVertical: 11,
    borderWidth: 1,
  },
  outlineBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  logRow: {
    borderRadius: 14,
    padding: 12,
    gap: 4,
    borderWidth: 1,
  },
  logTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  logTime: {
    fontSize: 11,
    fontWeight: '600',
  },
  logContent: {
    fontSize: 13,
    lineHeight: 18,
  },
  aboutFooter: {
    alignItems: 'center',
    paddingTop: 10,
    gap: 3,
  },
  aboutApp: {
    fontSize: 13,
    fontWeight: '700',
  },
  aboutDev: {
    fontSize: 12,
    fontWeight: '500',
  },
});
