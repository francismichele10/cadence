import {
  GlassStyle,
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from 'expo-glass-effect';
import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { useAppTheme } from '@/constants/palette';

interface GlassSurfaceProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  glassStyle?: GlassStyle;
  tintColor?: string;
  isInteractive?: boolean;
}

export function GlassSurface({
  children,
  style,
  glassStyle = 'regular',
  tintColor,
  isInteractive = false,
}: GlassSurfaceProps) {
  const { isDark } = useAppTheme();

  const canUseNativeGlass =
    Platform.OS === 'ios' &&
    isLiquidGlassAvailable() &&
    isGlassEffectAPIAvailable();

  if (canUseNativeGlass) {
    return (
      <GlassView
        glassEffectStyle={{
          style: glassStyle,
          animate: true,
          animationDuration: 0.3,
        }}
        colorScheme={isDark ? 'dark' : 'light'}
        tintColor={tintColor}
        isInteractive={isInteractive}
        style={[styles.nativeBase, style]}>
        {children}
      </GlassView>
    );
  }

  return (
    <View
      style={[
        styles.fallbackBase,
        {
          backgroundColor:
            tintColor ??
            (isDark
              ? 'rgba(32, 36, 34, 0.78)'
              : 'rgba(255, 255, 255, 0.72)'),
          borderColor: isDark
            ? 'rgba(255, 255, 255, 0.14)'
            : 'rgba(255, 255, 255, 0.85)',
        },
        style,
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  nativeBase: {
    overflow: 'hidden',
  },
  fallbackBase: {
    overflow: 'hidden',
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
});
