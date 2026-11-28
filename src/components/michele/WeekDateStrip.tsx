import React, { useEffect, useState } from 'react';
import {
  LayoutChangeEvent,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { CardRadii, useAppTheme } from '@/constants/palette';
import { DayStripItem } from '@/types/michele';

interface WeekDateStripProps {
  days: DayStripItem[];
  selectedDateKey: string;
  eventCountsByDate: Record<string, number>;
  onSelectDate: (dateKey: string) => void;
}

export function WeekDateStrip({
  days,
  selectedDateKey,
  eventCountsByDate,
  onSelectDate,
}: WeekDateStripProps) {
  const { palette } = useAppTheme();
  const [stripWidth, setStripWidth] = useState(0);
  const activeIndex = Math.max(
    0,
    days.findIndex((d) => d.isoDate === selectedDateKey)
  );

  const gap = 6;
  const pillWidth =
    stripWidth > 0 ? (stripWidth - gap * (days.length - 1)) / days.length : 0;

  const translateX = useSharedValue(0);

  useEffect(() => {
    if (pillWidth > 0) {
      translateX.value = withTiming(activeIndex * (pillWidth + gap), {
        duration: 230,
        easing: Easing.out(Easing.cubic),
      });
    }
  }, [activeIndex, pillWidth, translateX]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
    width: pillWidth,
  }));

  const handleLayout = (e: LayoutChangeEvent) => {
    setStripWidth(e.nativeEvent.layout.width);
  };

  return (
    <View onLayout={handleLayout} style={styles.row}>
      {pillWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.morphIndicator,
            { backgroundColor: palette.activePill },
            indicatorStyle,
          ]}>
          <View
            style={[
              styles.activeDot,
              { backgroundColor: palette.activePillText },
            ]}
          />
        </Animated.View>
      )}

      {days.map((day) => {
        const isActive = day.isoDate === selectedDateKey;
        const hasEvents = (eventCountsByDate[day.isoDate] ?? 0) > 0;

        return (
          <TouchableOpacity
            key={day.isoDate}
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
            activeOpacity={0.8}
            onPress={() => onSelectDate(day.isoDate)}
            style={[
              styles.pill,
              !isActive && { backgroundColor: palette.surfacePill },
            ]}>
            <View style={styles.dotSlot}>
              {!isActive && hasEvents ? (
                <View
                  style={[
                    styles.eventHintDot,
                    { backgroundColor: palette.coralCard },
                  ]}
                />
              ) : null}
            </View>
            <Text
              style={[
                styles.dayLabel,
                {
                  color: isActive
                    ? palette.activePillSubtext
                    : palette.inkMuted,
                },
              ]}>
              {day.dayLabel}
            </Text>
            <Text
              style={[
                styles.dayNumber,
                { color: isActive ? palette.activePillText : palette.ink },
              ]}>
              {day.dayNumber}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    position: 'relative',
  },
  morphIndicator: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: 68,
    borderRadius: CardRadii.pill,
    alignItems: 'center',
    paddingTop: 10,
    zIndex: 1,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  pill: {
    flex: 1,
    height: 68,
    borderRadius: CardRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    zIndex: 2,
  },
  dotSlot: {
    height: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2,
  },
  activeDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  eventHintDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    opacity: 0.85,
  },
  dayLabel: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  dayNumber: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 3,
  },
});
