import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { GlassSurface } from '@/components/michele/GlassSurface';
import { CardRadii, useAppTheme } from '@/constants/palette';
import { ScheduleEvent } from '@/types/michele';
import { formatShortDate, formatTimeWithMeridiem } from '@/utils/date';

interface UpNextStripProps {
  nextUpcomingEvent: ScheduleEvent | null;
  totalArmedReminders: number;
  onPressNextEvent: (event: ScheduleEvent) => void;
  onPressOpenUpdate: () => void;
}

export function UpNextStrip({
  nextUpcomingEvent,
  totalArmedReminders,
  onPressNextEvent,
  onPressOpenUpdate,
}: UpNextStripProps) {
  const { palette } = useAppTheme();

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={[styles.sectionTitle, { color: palette.ink }]}>
          Up Next
        </Text>
      </View>

      <GlassSurface style={[styles.card, { borderColor: palette.border }]}>
        {nextUpcomingEvent ? (
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => onPressNextEvent(nextUpcomingEvent)}
            style={styles.nextRow}>
            <View
              style={[styles.iconCircle, { backgroundColor: palette.white }]}>
              <Ionicons name="time-outline" size={18} color={palette.ink} />
            </View>
            <View style={styles.meta}>
              <Text
                numberOfLines={1}
                style={[styles.nextTitle, { color: palette.ink }]}>
                {nextUpcomingEvent.title}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.nextSub, { color: palette.inkMuted }]}>
                {formatShortDate(nextUpcomingEvent.start_iso)} •{' '}
                {formatTimeWithMeridiem(nextUpcomingEvent.start_iso)}
                {nextUpcomingEvent.is_virtual === 1
                  ? ' • Virtual'
                  : nextUpcomingEvent.location
                    ? ` • ${nextUpcomingEvent.location}`
                    : ''}
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={palette.inkMuted}
            />
          </TouchableOpacity>
        ) : (
          <View style={styles.nextRow}>
            <View
              style={[styles.iconCircle, { backgroundColor: palette.white }]}>
              <Ionicons
                name="checkmark-done-outline"
                size={18}
                color={palette.ink}
              />
            </View>
            <View style={styles.meta}>
              <Text style={[styles.nextTitle, { color: palette.ink }]}>
                All caught up
              </Text>
              <Text style={[styles.nextSub, { color: palette.inkMuted }]}>
                No upcoming classes or deadlines queued.
              </Text>
            </View>
          </View>
        )}

        <View style={[styles.divider, { backgroundColor: palette.border }]} />

        <View style={styles.footerRow}>
          <View style={styles.reminderInfo}>
            <Ionicons
              name="notifications-outline"
              size={14}
              color={palette.inkMuted}
            />
            <Text style={[styles.footerText, { color: palette.inkMuted }]}>
              {totalArmedReminders} local reminder
              {totalArmedReminders === 1 ? '' : 's'} active
            </Text>
          </View>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={onPressOpenUpdate}
            style={[
              styles.quickBtn,
              {
                backgroundColor: palette.white,
                borderColor: palette.border,
              },
            ]}>
            <Text style={[styles.quickBtnText, { color: palette.ink }]}>
              Update Plan
            </Text>
          </TouchableOpacity>
        </View>
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  card: {
    borderRadius: CardRadii.card,
    padding: 15,
    gap: 12,
    borderWidth: 1,
  },
  nextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    flex: 1,
  },
  nextTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  nextSub: {
    fontSize: 12,
    marginTop: 2,
  },
  divider: {
    height: 1,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reminderInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  footerText: {
    fontSize: 12,
    fontWeight: '500',
  },
  quickBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: CardRadii.pill,
    borderWidth: 1,
  },
  quickBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
