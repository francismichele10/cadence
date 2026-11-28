import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, { Easing, FadeIn, SlideInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CardRadii, useAppTheme } from '@/constants/palette';
import { ScheduleEvent } from '@/types/michele';
import { formatShortDate, formatTimeRange } from '@/utils/date';

interface EventDetailModalProps {
  event: ScheduleEvent | null;
  onClose: () => void;
  onToggleVirtual: (event: ScheduleEvent) => void;
  onUpdateLocation: (event: ScheduleEvent, location: string) => Promise<void>;
  onToggleComplete: (event: ScheduleEvent) => void;
  onDelete: (event: ScheduleEvent) => void;
}

function getEditableLocation(location: string | null | undefined): string {
  if (!location || location.trim().toLowerCase() === 'virtual') return '';
  return location;
}

function EventDetailSheet({
  event,
  onClose,
  onToggleVirtual,
  onUpdateLocation,
  onToggleComplete,
  onDelete,
}: Omit<EventDetailModalProps, 'event'> & { event: ScheduleEvent }) {
  const { palette } = useAppTheme();
  const [editingLocation, setEditingLocation] = useState(false);
  const [locationDraft, setLocationDraft] = useState(() =>
    getEditableLocation(event.location)
  );

  const displayLocation =
    event.is_virtual === 1
      ? 'Virtual Session'
      : event.location && event.location.toLowerCase() !== 'virtual'
        ? event.location
        : 'On Campus';

  const handleSaveLocation = async () => {
    const cleaned = locationDraft.trim();
    if (!cleaned) return;
    await onUpdateLocation(event, cleaned);
    setEditingLocation(false);
  };

  return (
    <SafeAreaView
      edges={['bottom']}
      style={[styles.sheet, { backgroundColor: palette.canvas }]}>
      <View style={styles.topBar}>
        <View style={[styles.badge, { backgroundColor: palette.taupeCard }]}>
          <Text style={[styles.badgeText, { color: palette.cardInk }]}>
            {event.priority} • {event.event_type.toUpperCase()}
          </Text>
        </View>
        <TouchableOpacity
          onPress={onClose}
          style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}>
          <Ionicons name="close" size={18} color={palette.ink} />
        </TouchableOpacity>
      </View>

      <Text style={[styles.title, { color: palette.ink }]}>{event.title}</Text>
      <Text style={[styles.meta, { color: palette.inkMuted }]}>
        {formatShortDate(event.start_iso)} •{' '}
        {formatTimeRange(event.start_iso, event.end_iso)}
      </Text>

      <View style={styles.detailGrid}>
        <View style={styles.detailItem}>
          <Ionicons
            name="person-outline"
            size={16}
            color={palette.inkMuted}
          />
          <Text style={[styles.detailText, { color: palette.inkSecondary }]}>
            {event.lecturer || 'No lecturer assigned'}
          </Text>
        </View>
        <View style={styles.detailItem}>
          <Ionicons
            name={
              event.is_virtual === 1 ? 'videocam-outline' : 'location-outline'
            }
            size={16}
            color={palette.inkMuted}
          />
          <Text style={[styles.detailText, { color: palette.inkSecondary }]}>
            {displayLocation}
          </Text>
          {event.is_virtual === 0 && (
            <TouchableOpacity
              onPress={() => {
                setLocationDraft(getEditableLocation(event.location));
                setEditingLocation((prev) => !prev);
              }}
              style={styles.editLocLink}>
              <Text
                style={[styles.editLocText, { color: palette.inkMuted }]}>
                {editingLocation ? 'Cancel' : 'Edit room'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {editingLocation && event.is_virtual === 0 && (
        <View style={styles.locEditRow}>
          <TextInput
            value={locationDraft}
            onChangeText={setLocationDraft}
            placeholder="Enter room (e.g. CLT 304)"
            placeholderTextColor={palette.inkSubtle}
            onSubmitEditing={handleSaveLocation}
            style={[
              styles.locInput,
              {
                backgroundColor: palette.surfaceSoft,
                color: palette.ink,
                borderColor: palette.border,
              },
            ]}
          />
          <TouchableOpacity
            onPress={handleSaveLocation}
            style={[
              styles.locSaveBtn,
              { backgroundColor: palette.activePill },
            ]}>
            <Text
              style={[styles.locSaveText, { color: palette.activePillText }]}>
              Save
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {event.notes ? (
        <View
          style={[styles.notesBox, { backgroundColor: palette.surfaceSoft }]}>
          <Text style={[styles.notesText, { color: palette.inkSecondary }]}>
            {event.notes}
          </Text>
        </View>
      ) : null}

      <View style={styles.actions}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => {
            setEditingLocation(false);
            onToggleVirtual(event);
          }}
          style={[
            styles.secondaryBtn,
            {
              backgroundColor: palette.surfaceSoft,
              borderColor: palette.border,
            },
          ]}>
          <Ionicons name="videocam-outline" size={16} color={palette.ink} />
          <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>
            {event.is_virtual === 1 ? 'Switch In-Person' : 'Move to Virtual'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => onToggleComplete(event)}
          style={[
            styles.primaryBtn,
            { backgroundColor: palette.activePill },
          ]}>
          <Ionicons
            name="checkmark-circle-outline"
            size={16}
            color={palette.activePillText}
          />
          <Text
            style={[
              styles.primaryBtnText,
              { color: palette.activePillText },
            ]}>
            {event.completed === 1 ? 'Reopen' : 'Mark Done'}
          </Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => onDelete(event)}
        style={styles.deleteBtn}>
        <Text style={[styles.deleteText, { color: palette.danger }]}>
          Delete from Schedule
        </Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

export function EventDetailModal({
  event,
  onClose,
  onToggleVirtual,
  onUpdateLocation,
  onToggleComplete,
  onDelete,
}: EventDetailModalProps) {
  if (!event) return null;

  return (
    <Modal
      visible={Boolean(event)}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <Animated.View entering={FadeIn.duration(180)} style={styles.backdrop}>
        <Pressable
          accessibilityLabel="Close event details"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <Animated.View
          entering={SlideInDown.duration(240).easing(Easing.out(Easing.cubic))}>
          <EventDetailSheet
            key={event.id}
            event={event}
            onClose={onClose}
            onToggleVirtual={onToggleVirtual}
            onUpdateLocation={onUpdateLocation}
            onToggleComplete={onToggleComplete}
            onDelete={onDelete}
          />
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 22, 21, 0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 22,
    gap: 12,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: CardRadii.pill,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  meta: {
    fontSize: 14,
    fontWeight: '500',
  },
  detailGrid: {
    gap: 8,
    marginTop: 4,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailText: {
    fontSize: 13.5,
  },
  editLocLink: {
    marginLeft: 'auto',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  editLocText: {
    fontSize: 12,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  locEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  locInput: {
    flex: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
    borderWidth: 1,
  },
  locSaveBtn: {
    borderRadius: CardRadii.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  locSaveText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  notesBox: {
    borderRadius: 16,
    padding: 13,
  },
  notesText: {
    fontSize: 13,
    lineHeight: 18,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: CardRadii.pill,
    paddingVertical: 13,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: CardRadii.pill,
    paddingVertical: 13,
  },
  primaryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  deleteBtn: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  deleteText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
