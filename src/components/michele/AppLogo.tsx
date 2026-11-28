import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

interface AppLogoProps {
  size?: number;
  isDark?: boolean;
}

export function AppLogo({ size = 76, isDark = false }: AppLogoProps) {
  const frameFill = isDark ? '#222624' : '#1E2321';
  const accentStroke = isDark ? '#E5DDD0' : '#FAF9F6';
  const terracotta = '#EE8C6E';
  const sage = '#8FB9A8';

  return (
    <Svg width={size} height={size} viewBox="0 0 80 80" fill="none">
      {/* Formal rounded architectural squircle */}
      <Rect
        x="4"
        y="4"
        width="72"
        height="72"
        rx="22"
        fill={frameFill}
      />

      {/* Overlapping rhythm/cadence arcs */}
      <Path
        d="M52 24C46.5 19.8 39.2 18.8 32.5 21.6C23.4 25.4 18.8 35.6 22 45.2C25.1 54.4 34.7 59.8 44.2 57.6C47.4 56.8 50.2 55.2 52.5 53"
        stroke={accentStroke}
        strokeWidth="5.2"
        strokeLinecap="round"
      />

      {/* Inner schedule bar accents */}
      <Rect x="36" y="34" width="22" height="5.5" rx="2.75" fill={sage} />
      <Rect x="36" y="43.5" width="15" height="5.5" rx="2.75" fill={terracotta} />
    </Svg>
  );
}
