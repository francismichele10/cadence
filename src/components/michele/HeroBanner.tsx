import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { GlassSurface } from '@/components/michele/GlassSurface';
import { CardRadii, useAppTheme } from '@/constants/palette';
import { ScheduleEvent } from '@/types/michele';
import { formatTimeWithMeridiem } from '@/utils/date';

const HERO_IMAGES = [
  require('@/assets/hero/bg-1.jpg'),
  require('@/assets/hero/bg-2.jpg'),
  require('@/assets/hero/bg-3.jpg'),
  require('@/assets/hero/bg-4.jpg'),
  require('@/assets/hero/bg-5.jpg'),
] as const;

const TEN_MINUTES_MS = 10 * 60 * 1000;

function pickRandomIndex(excludeIndex?: number): number {
  if (HERO_IMAGES.length <= 1) return 0;
  let next = Math.floor(Math.random() * HERO_IMAGES.length);
  if (excludeIndex !== undefined && next === excludeIndex) {
    next =
      (next + 1 + Math.floor(Math.random() * (HERO_IMAGES.length - 1))) %
      HERO_IMAGES.length;
  }
  return next;
}

function formatHeroTimer(
  nowMs: number,
  currentEvent: ScheduleEvent | null,
  nextUpcomingEvent: ScheduleEvent | null
): { timerValue: string; timerCaption: string } {
  if (currentEvent) {
    const startMs = new Date(currentEvent.start_iso).getTime();
    const endMs = currentEvent.end_iso
      ? new Date(currentEvent.end_iso).getTime()
      : startMs + 60 * 60 * 1000;
    const minsLeft = Math.max(1, Math.round((endMs - nowMs) / 60000));
    const h = Math.floor(minsLeft / 60);
    const m = minsLeft % 60;
    const value = h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
    return { timerValue: value, timerCaption: 'Remaining' };
  }

  if (nextUpcomingEvent) {
    const targetMs = new Date(nextUpcomingEvent.start_iso).getTime();
    const diffMin = Math.max(1, Math.round((targetMs - nowMs) / 60000));
    const days = Math.floor(diffMin / (60 * 24));
    const remHours = Math.floor((diffMin % (60 * 24)) / 60);
    const mins = diffMin % 60;

    if (days >= 1) {
      return {
        timerValue: remHours > 0 ? `In ${days}d ${remHours}h` : `In ${days}d`,
        timerCaption: 'Until next class',
      };
    }
    if (remHours > 0) {
      return {
        timerValue: mins > 0 ? `In ${remHours}h ${mins}m` : `In ${remHours}h`,
        timerCaption: 'Until next class',
      };
    }
    return { timerValue: `In ${mins}m`, timerCaption: 'Until next class' };
  }

  return { timerValue: 'All Clear', timerCaption: 'No upcoming classes' };
}

interface HeroBannerProps {
  nowMs: number;
  currentEvent: ScheduleEvent | null;
  nextUpcomingEvent: ScheduleEvent | null;
  onPressHero: (event: ScheduleEvent | null) => void;
}

export function HeroBanner({
  nowMs,
  currentEvent,
  nextUpcomingEvent,
  onPressHero,
}: HeroBannerProps) {
  const { isDark } = useAppTheme();
  const displayEvent = currentEvent ?? nextUpcomingEvent;
  const [pressed, setPressed] = useState(false);
  const [imageIndex, setImageIndex] = useState<number>(() => pickRandomIndex());
  const pressScale = useSharedValue(1);

  useEffect(() => {
    const timer = setInterval(() => {
      setImageIndex((prev) => pickRandomIndex(prev));
    }, TEN_MINUTES_MS);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    pressScale.value = withTiming(pressed ? 0.985 : 1, {
      duration: 120,
      easing: Easing.out(Easing.quad),
    });
  }, [pressed, pressScale]);

  const cardPressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  const headline = currentEvent ? currentEvent.title : 'Free Period';

  const subtitle = currentEvent
    ? `Until ${
        currentEvent.end_iso
          ? formatTimeWithMeridiem(currentEvent.end_iso)
          : formatTimeWithMeridiem(currentEvent.start_iso)
      }${
        currentEvent.is_virtual === 1
          ? ' • Virtual'
          : currentEvent.location
            ? ` • ${currentEvent.location}`
            : ''
      }`
    : nextUpcomingEvent
      ? `Next: ${nextUpcomingEvent.title}\n${formatTimeWithMeridiem(
          nextUpcomingEvent.start_iso
        )}`
      : 'Enjoy your free time';

  const { timerValue } = formatHeroTimer(
    nowMs,
    currentEvent,
    nextUpcomingEvent
  );

  const titleColor = isDark ? '#F5F7FA' : '#0F172A';
  const subColor = isDark ? '#DCE3EC' : '#1E293B';

  return (
    <Animated.View style={cardPressStyle}>
      <Pressable
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        onPress={() => onPressHero(displayEvent)}
        style={styles.wrapper}>
        <View style={styles.outerClip}>
          {/* Bundled offline random backdrop image rotating every 10 minutes */}
          <Image
            source={HERO_IMAGES[imageIndex]}
            contentFit="cover"
            transition={450}
            style={StyleSheet.absoluteFill}
          />

          {/* Subtle contrast scrim so frosted glass and typography stay crisp */}
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: isDark
                  ? 'rgba(12, 16, 22, 0.44)'
                  : 'rgba(244, 247, 251, 0.36)',
              },
            ]}
          />

          {/* Full-card iOS frosted glass surface */}
          <GlassSurface
            glassStyle="regular"
            tintColor={
              isDark ? 'rgba(18, 22, 28, 0.45)' : 'rgba(255, 255, 255, 0.48)'
            }
            style={[
              styles.card,
              {
                borderColor: isDark
                  ? 'rgba(255,255,255,0.24)'
                  : 'rgba(255,255,255,0.88)',
              },
            ]}>
            <View style={styles.topBlock}>
              <Text
                numberOfLines={1}
                style={[styles.headline, { color: titleColor }]}>
                {headline}
              </Text>
              <Text
                numberOfLines={2}
                style={[styles.subtitle, { color: subColor }]}>
                {subtitle}
              </Text>
            </View>

            <GlassSurface
              glassStyle="clear"
              tintColor={
                isDark
                  ? 'rgba(255, 255, 255, 0.14)'
                  : 'rgba(255, 255, 255, 0.65)'
              }
              style={styles.timerBox}>
              <Text
                numberOfLines={1}
                style={[styles.timerValue, { color: titleColor }]}>
                {timerValue}
              </Text>
            </GlassSurface>
          </GlassSurface>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: CardRadii.card,
    shadowColor: '#0F172A',
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  outerClip: {
    borderRadius: CardRadii.card,
    overflow: 'hidden',
    minHeight: 164,
    position: 'relative',
  },
  card: {
    borderRadius: CardRadii.card,
    paddingHorizontal: 20,
    paddingVertical: 18,
    minHeight: 164,
    justifyContent: 'space-between',
    gap: 14,
    borderWidth: 1.25,
  },
  topBlock: {
    gap: 4,
  },
  headline: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '600',
  },
  timerBox: {
    alignSelf: 'flex-start',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  timerValue: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
});
