import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CardRadii, useAppTheme } from '@/constants/palette';

export function HomeSkeleton() {
  const { isDark, palette } = useAppTheme();
  const pulse = useSharedValue(0.45);

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(0.85, { duration: 750, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.45, { duration: 750, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [pulse]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }));

  const blockColor = isDark ? '#232725' : '#E6E3DC';
  const cardTint = isDark ? '#1B1F1D' : '#EDEAE3';

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: palette.canvas }]}
      edges={['top', 'left', 'right', 'bottom']}>
      <Animated.View style={[styles.container, pulseStyle]}>
        {/* Header Skeleton */}
        <View style={styles.headerRow}>
          <View style={[styles.circle, { backgroundColor: blockColor }]} />
          <View style={styles.headerCenter}>
            <View
              style={[styles.titleBar, { backgroundColor: blockColor }]}
            />
            <View style={[styles.subBar, { backgroundColor: blockColor }]} />
          </View>
          <View style={[styles.circle, { backgroundColor: blockColor }]} />
        </View>

        {/* Hero Card Skeleton */}
        <View style={[styles.heroBox, { backgroundColor: cardTint }]}>
          <View
            style={[styles.heroTitleBar, { backgroundColor: blockColor }]}
          />
          <View style={[styles.heroSubBar, { backgroundColor: blockColor }]} />
          <View
            style={[styles.heroTimerPill, { backgroundColor: blockColor }]}
          />
        </View>

        {/* 7-Day Date Strip Skeleton */}
        <View style={styles.dateRow}>
          {Array.from({ length: 7 }).map((_, i) => (
            <View
              key={i}
              style={[styles.dayPill, { backgroundColor: blockColor }]}
            />
          ))}
        </View>

        {/* Plan Grid Section Skeleton */}
        <View style={[styles.sectionHeader, { backgroundColor: blockColor }]} />
        <View style={styles.gridRow}>
          <View style={[styles.planCard, { backgroundColor: cardTint }]} />
          <View style={[styles.planCard, { backgroundColor: cardTint }]} />
        </View>

        {/* Up Next Section Skeleton */}
        <View
          style={[
            styles.sectionHeader,
            { backgroundColor: blockColor, width: 90 },
          ]}
        />
        <View style={[styles.upNextBox, { backgroundColor: cardTint }]} />
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    paddingHorizontal: 20,
    paddingTop: 14,
    gap: 18,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  headerCenter: {
    alignItems: 'center',
    gap: 6,
  },
  titleBar: {
    width: 170,
    height: 16,
    borderRadius: 8,
  },
  subBar: {
    width: 86,
    height: 11,
    borderRadius: 6,
  },
  heroBox: {
    height: 164,
    borderRadius: CardRadii.card,
    padding: 20,
    justifyContent: 'space-between',
  },
  heroTitleBar: {
    width: 160,
    height: 24,
    borderRadius: 10,
  },
  heroSubBar: {
    width: 190,
    height: 14,
    borderRadius: 7,
  },
  heroTimerPill: {
    width: 116,
    height: 42,
    borderRadius: 16,
    marginTop: 8,
  },
  dateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  dayPill: {
    flex: 1,
    height: 68,
    borderRadius: CardRadii.pill,
  },
  sectionHeader: {
    width: 120,
    height: 18,
    borderRadius: 8,
  },
  gridRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  planCard: {
    width: '48.3%',
    height: 172,
    borderRadius: CardRadii.card,
  },
  upNextBox: {
    height: 112,
    borderRadius: CardRadii.card,
  },
});
