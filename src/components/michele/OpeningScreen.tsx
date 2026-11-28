import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import {
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, {
  Easing,
  Keyframe,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppLogo } from '@/components/michele/AppLogo';
import { GlassSurface } from '@/components/michele/GlassSurface';
import { CardRadii, useAppTheme } from '@/constants/palette';
import { initializeNotifications } from '@/services/notifications';

interface OpeningScreenProps {
  brandSplashOnly?: boolean;
  onComplete: (username: string) => Promise<void>;
}

const formEnterKeyframe = new Keyframe({
  0: {
    opacity: 0,
    transform: [{ translateY: 20 }],
  },
  100: {
    opacity: 1,
    transform: [{ translateY: 0 }],
    easing: Easing.out(Easing.cubic),
  },
}).duration(380);

const welcomeEnterKeyframe = new Keyframe({
  0: {
    opacity: 0,
    transform: [{ translateY: 16 }],
  },
  100: {
    opacity: 1,
    transform: [{ translateY: 0 }],
    easing: Easing.out(Easing.cubic),
  },
}).duration(320);

export function OpeningScreen({
  brandSplashOnly = false,
  onComplete,
}: OpeningScreenProps) {
  const { isDark, palette } = useAppTheme();
  const [name, setName] = useState('');
  const [confirmedName, setConfirmedName] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // For brand-new users, check/request notification permission first
  const [permState, setPermState] = useState<
    'checking' | 'granted' | 'denied'
  >(brandSplashOnly || Platform.OS === 'web' ? 'granted' : 'checking');

  const logoScale = useSharedValue(0.92);
  const logoOpacity = useSharedValue(0);

  useEffect(() => {
    logoScale.value = withTiming(1, {
      duration: 420,
      easing: Easing.out(Easing.cubic),
    });
    logoOpacity.value = withTiming(1, {
      duration: 380,
      easing: Easing.out(Easing.cubic),
    });
  }, [logoScale, logoOpacity]);

  useEffect(() => {
    if (brandSplashOnly || Platform.OS === 'web') return;
    let cancelled = false;
    (async () => {
      const res = await initializeNotifications();
      if (cancelled) return;
      if (res.granted) {
        setPermState('granted');
      } else {
        setPermState('denied');
        if (Platform.OS === 'android') {
          setTimeout(() => {
            if (!cancelled) {
              BackHandler.exitApp();
            }
          }, 1600);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [brandSplashOnly]);

  const logoAnimStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ scale: logoScale.value }],
  }));

  const handleContinue = async () => {
    const trimmed = name.trim();
    if (!trimmed || submitting) return;
    Keyboard.dismiss();
    setSubmitting(true);
    setConfirmedName(trimmed);

    setTimeout(() => {
      void onComplete(trimmed);
    }, 1400);
  };

  const bgGradient = isDark
    ? (['#141817', '#0F1211', '#181D1B'] as const)
    : (['#E4E0D6', '#D8D4C8', '#DFDBD0'] as const);

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={bgGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardWrap}>
          <View style={styles.centerContainer}>
            <Animated.View style={[styles.logoBlock, logoAnimStyle]}>
              <AppLogo size={88} isDark={isDark} />
              <Text style={[styles.brandName, { color: palette.ink }]}>
                Cadence
              </Text>
              <Text style={[styles.tagline, { color: palette.inkSecondary }]}>
                Offline Timetable & Class Reminders
              </Text>
            </Animated.View>

            {brandSplashOnly ? null : permState === 'checking' ? (
              <Animated.View
                entering={welcomeEnterKeyframe}
                style={styles.welcomeWrap}>
                <GlassSurface
                  style={[styles.welcomeCard, { borderColor: palette.border }]}>
                  <Text style={[styles.promptTitle, { color: palette.ink }]}>
                    Requesting Notification Permission
                  </Text>
                  <Text
                    style={[
                      styles.promptSub,
                      { color: palette.inkMuted, textAlign: 'center' },
                    ]}>
                    Cadence needs notification permission to remind you before your classes.
                  </Text>
                </GlassSurface>
              </Animated.View>
            ) : permState === 'denied' ? (
              <Animated.View
                entering={welcomeEnterKeyframe}
                style={styles.formWrap}>
                <GlassSurface
                  style={[styles.formCard, { borderColor: palette.border }]}>
                  <Text style={[styles.promptTitle, { color: palette.ink }]}>
                    Permission Required
                  </Text>
                  <Text style={[styles.promptSub, { color: palette.inkMuted }]}>
                    Notification permission was declined. Cadence will close—reopen the app and accept the permission to continue.
                  </Text>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => {
                      if (Platform.OS === 'android') {
                        BackHandler.exitApp();
                      } else {
                        void Linking.openSettings();
                      }
                    }}
                    style={[
                      styles.primaryBtn,
                      { backgroundColor: palette.activePill },
                    ]}>
                    <Text
                      style={[
                        styles.primaryBtnText,
                        { color: palette.activePillText },
                      ]}>
                      {Platform.OS === 'android'
                        ? 'Close App'
                        : 'Open Settings'}
                    </Text>
                  </TouchableOpacity>
                </GlassSurface>
              </Animated.View>
            ) : confirmedName ? (
              <Animated.View
                entering={welcomeEnterKeyframe}
                style={styles.welcomeWrap}>
                <GlassSurface
                  style={[
                    styles.welcomeCard,
                    { borderColor: palette.border },
                  ]}>
                  <Text style={[styles.welcomeText, { color: palette.ink }]}>
                    Welcome to Cadence, {confirmedName}!
                  </Text>
                  <Text
                    style={[styles.welcomeSub, { color: palette.inkMuted }]}>
                    Opening your offline workspace...
                  </Text>
                </GlassSurface>
              </Animated.View>
            ) : (
              <Animated.View
                entering={formEnterKeyframe}
                style={styles.formWrap}>
                <GlassSurface
                  style={[styles.formCard, { borderColor: palette.border }]}>
                  <Text style={[styles.promptTitle, { color: palette.ink }]}>
                    Choose your username
                  </Text>
                  <Text
                    style={[styles.promptSub, { color: palette.inkMuted }]}>
                    Saved locally on your phone. You can change it anytime in Settings.
                  </Text>

                  <TextInput
                    value={name}
                    onChangeText={setName}
                    onSubmitEditing={handleContinue}
                    returnKeyType="done"
                    autoCapitalize="words"
                    placeholder="e.g. Francis"
                    placeholderTextColor={palette.inkSubtle}
                    style={[
                      styles.input,
                      {
                        backgroundColor: isDark ? '#1D211F' : '#FAF9F6',
                        color: palette.ink,
                        borderColor: palette.border,
                      },
                    ]}
                  />

                  <TouchableOpacity
                    activeOpacity={0.85}
                    disabled={name.trim().length === 0 || submitting}
                    onPress={handleContinue}
                    style={[
                      styles.primaryBtn,
                      { backgroundColor: palette.activePill },
                      name.trim().length === 0 && styles.btnDisabled,
                    ]}>
                    <Text
                      style={[
                        styles.primaryBtnText,
                        { color: palette.activePillText },
                      ]}>
                      Get Started
                    </Text>
                  </TouchableOpacity>
                </GlassSurface>
              </Animated.View>
            )}
          </View>

          <View style={styles.footer}>
            <Text style={[styles.footerText, { color: palette.inkSecondary }]}>
              Developed by Michele Technologies
            </Text>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  keyboardWrap: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 28,
  },
  logoBlock: {
    alignItems: 'center',
    gap: 10,
  },
  brandName: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.8,
    marginTop: 4,
  },
  tagline: {
    fontSize: 13.5,
    fontWeight: '500',
  },
  formWrap: {
    width: '100%',
  },
  formCard: {
    borderRadius: CardRadii.card,
    padding: 20,
    gap: 12,
    borderWidth: 1,
  },
  promptTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  promptSub: {
    fontSize: 13,
    lineHeight: 18,
  },
  input: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontWeight: '500',
    borderWidth: 1,
    marginTop: 2,
  },
  primaryBtn: {
    borderRadius: CardRadii.pill,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  btnDisabled: {
    opacity: 0.4,
  },
  welcomeWrap: {
    width: '100%',
  },
  welcomeCard: {
    borderRadius: CardRadii.card,
    padding: 24,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
  },
  welcomeText: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.4,
  },
  welcomeSub: {
    fontSize: 13,
    fontWeight: '500',
  },
  footer: {
    paddingBottom: 16,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
