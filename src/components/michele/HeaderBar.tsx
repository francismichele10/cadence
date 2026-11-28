import { Ionicons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { GlassSurface } from '@/components/michele/GlassSurface';
import { useAppTheme } from '@/constants/palette';
import { getUsernameInitials } from '@/services/userProfile';
import { formatHeaderDate, getTimeOfDayGreeting } from '@/utils/date';

interface HeaderBarProps {
  username: string;
  nowMs: number;
  onPressProfile: () => void;
  onPressToday: () => void;
}

export function HeaderBar({
  username,
  nowMs,
  onPressProfile,
  onPressToday,
}: HeaderBarProps) {
  const { isDark, palette, toggleTheme } = useAppTheme();
  const greeting = getTimeOfDayGreeting(nowMs);
  const initials = getUsernameInitials(username);
  const iconRotate = useSharedValue(isDark ? 180 : 0);

  useEffect(() => {
    iconRotate.value = withTiming(isDark ? 180 : 0, {
      duration: 240,
      easing: Easing.out(Easing.cubic),
    });
  }, [isDark, iconRotate]);

  const iconAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${iconRotate.value}deg` }],
  }));

  return (
    <View style={styles.container}>
      <TouchableOpacity
        accessibilityLabel="Profile, upload, update and settings"
        activeOpacity={0.8}
        onPress={onPressProfile}
        style={[
          styles.avatarButton,
          {
            backgroundColor: isDark ? '#2C3330' : '#252A27',
            borderColor: palette.white,
          },
        ]}>
        <View style={styles.avatarInner}>
          <Text style={styles.avatarText}>{initials}</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        accessibilityLabel="Jump to today"
        activeOpacity={0.75}
        onPress={onPressToday}
        style={styles.centerBlock}>
        <Text numberOfLines={1} style={[styles.greeting, { color: palette.ink }]}>
          {greeting}, {username}
        </Text>
        <Text style={[styles.dateSubtitle, { color: palette.inkMuted }]}>
          {formatHeaderDate(new Date(nowMs))}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        accessibilityLabel={
          isDark ? 'Switch to light mode' : 'Switch to dark mode'
        }
        activeOpacity={0.75}
        onPress={toggleTheme}>
        <GlassSurface isInteractive style={styles.themeButton}>
          <Animated.View style={iconAnimatedStyle}>
            <Ionicons
              name={isDark ? 'sunny-outline' : 'moon-outline'}
              size={20}
              color={palette.ink}
            />
          </Animated.View>
        </GlassSurface>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  avatarButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  avatarInner: {
    width: '100%',
    height: '100%',
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  centerBlock: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  greeting: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  dateSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  themeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
