import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  Keyframe,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { GlassSurface } from '@/components/michele/GlassSurface';
import { CardRadii, useAppTheme } from '@/constants/palette';
import { ScheduleEvent } from '@/types/michele';
import { formatShortDate, formatTimeRange } from '@/utils/date';

interface PlanGridProps {
  events: ScheduleEvent[];
  colorIndexById: Record<number, number>;
  sectionTitle: string;
  selectedDateKey: string;
  onPressEvent: (event: ScheduleEvent) => void;
}

function createRiseEntering(delayMs: number) {
  return new Keyframe({
    0: {
      opacity: 0,
      transform: [{ translateY: 22 }],
    },
    100: {
      opacity: 1,
      transform: [{ translateY: 0 }],
      easing: Easing.out(Easing.cubic),
    },
  })
    .delay(delayMs)
    .duration(280);
}

function getInitials(name: string | null): string {
  if (!name) return 'FM';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function PlanCard({
  item,
  index,
  colorIndex,
  onPress,
}: {
  item: ScheduleEvent;
  index: number;
  colorIndex: number;
  onPress: (event: ScheduleEvent) => void;
}) {
  const { isDark, palette } = useAppTheme();
  const [pressed, setPressed] = useState(false);
  const pressScale = useSharedValue(1);

  useEffect(() => {
    pressScale.value = withTiming(pressed ? 0.98 : 1, {
      duration: 120,
      easing: Easing.out(Easing.quad),
    });
  }, [pressed, pressScale]);

  const animatedCardStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  const variant =
    palette.cardVariants[colorIndex % palette.cardVariants.length];
  const cardBg = variant.bg;
  const subColor = variant.sub;
  const isDone = item.completed === 1;

  return (
    <Animated.View
      entering={createRiseEntering(Math.min(index, 5) * 45)}
      style={[styles.cardWrapper, animatedCardStyle]}>
      <Pressable
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        onPress={() => onPress(item)}
        style={[
          styles.card,
          { backgroundColor: cardBg },
          isDone && styles.completedCard,
        ]}>
        <View style={styles.cardTopRow}>
          <GlassSurface
            glassStyle="clear"
            tintColor={
              isDark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.85)'
            }
            style={styles.priorityPill}>
            <Text style={[styles.priorityText, { color: palette.cardInk }]}>
              {item.priority}
            </Text>
          </GlassSurface>

          <View style={styles.badgeIcons}>
            {item.is_virtual === 1 && (
              <GlassSurface
                glassStyle="clear"
                tintColor={
                  isDark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.55)'
                }
                style={styles.miniTag}>
                <Ionicons name="videocam" size={11} color={palette.cardInk} />
              </GlassSurface>
            )}
            {Boolean(item.notification_id) && (
              <GlassSurface
                glassStyle="clear"
                tintColor={
                  isDark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.55)'
                }
                style={styles.miniTag}>
                <Ionicons
                  name="notifications"
                  size={11}
                  color={palette.cardInk}
                />
              </GlassSurface>
            )}
          </View>
        </View>

        <View style={styles.cardBody}>
          <Text
            numberOfLines={2}
            style={[
              styles.cardTitle,
              { color: palette.cardInk },
              isDone && styles.strikethrough,
            ]}>
            {item.title}
          </Text>
          <Text numberOfLines={1} style={[styles.cardTime, { color: subColor }]}>
            {formatShortDate(item.start_iso)}  •{' '}
            {formatTimeRange(item.start_iso, item.end_iso)}
          </Text>
        </View>

        <View style={styles.cardFooter}>
          <View style={styles.lecturerAvatar}>
            <Text style={[styles.lecturerInitials, { color: palette.cardInk }]}>
              {getInitials(item.lecturer || item.course_code)}
            </Text>
          </View>
          <View style={styles.lecturerMeta}>
            <Text
              numberOfLines={1}
              style={[styles.lecturerName, { color: palette.cardInk }]}>
              {item.lecturer || 'Self-Paced'}
            </Text>
            <Text
              numberOfLines={1}
              style={[styles.courseTag, { color: subColor }]}>
              {item.is_virtual === 1
                ? `Virtual${item.course_code ? ` • ${item.course_code}` : ''}`
                : item.course_code || item.location || item.event_type}
            </Text>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export function PlanGrid({
  events,
  colorIndexById,
  sectionTitle,
  selectedDateKey,
  onPressEvent,
}: PlanGridProps) {
  const { palette } = useAppTheme();

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={[styles.sectionTitle, { color: palette.ink }]}>
          {sectionTitle}
        </Text>
      </View>

      {events.length === 0 ? (
        <Animated.View key={`empty-${selectedDateKey}`} entering={createRiseEntering(0)}>
          <GlassSurface
            style={[
              styles.emptyCard,
              {
                borderColor: palette.border,
              },
            ]}>
            <Text style={[styles.emptyTitle, { color: palette.ink }]}>
              No classes scheduled yet
            </Text>
            <Text style={[styles.emptySubtitle, { color: palette.inkMuted }]}>
              Tap your profile avatar in the top-left to upload your timetable (.pdf, .docx, .doc, .xlsx, .xls) or share one straight into Cadence from another app.
            </Text>
          </GlassSurface>
        </Animated.View>
      ) : (
        <View key={selectedDateKey} style={styles.grid}>
          {events.map((item, index) => (
            <PlanCard
              key={`${selectedDateKey}-${item.id}`}
              item={item}
              index={index}
              colorIndex={colorIndexById[item.id] ?? index}
              onPress={onPressEvent}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 12,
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
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  cardWrapper: {
    width: '48.3%',
  },
  card: {
    width: '100%',
    borderRadius: CardRadii.card,
    padding: 15,
    minHeight: 172,
    justifyContent: 'space-between',
  },
  completedCard: {
    opacity: 0.62,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  priorityPill: {
    borderRadius: CardRadii.pill,
    paddingHorizontal: 11,
    paddingVertical: 4,
  },
  priorityText: {
    fontSize: 11,
    fontWeight: '600',
  },
  badgeIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  miniTag: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    marginVertical: 10,
  },
  cardTitle: {
    fontSize: 15.5,
    lineHeight: 20,
    fontWeight: '700',
    letterSpacing: -0.25,
  },
  strikethrough: {
    textDecorationLine: 'line-through',
  },
  cardTime: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 5,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lecturerAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  lecturerInitials: {
    fontSize: 10,
    fontWeight: '700',
  },
  lecturerMeta: {
    flex: 1,
  },
  lecturerName: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  courseTag: {
    fontSize: 10.5,
    fontWeight: '500',
    marginTop: 1,
  },
  emptyCard: {
    borderRadius: CardRadii.card,
    padding: 20,
    borderWidth: 1,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptySubtitle: {
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
});
