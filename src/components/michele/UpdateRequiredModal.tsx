import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, { Easing, FadeIn, SlideInDown } from 'react-native-reanimated';

import { CardRadii, useAppTheme } from '@/constants/palette';
import { UpdateInstallStage } from '@/services/appUpdater';

interface UpdateRequiredModalProps {
  visible: boolean;
  stage: UpdateInstallStage;
  errorMsg: string | null;
  onDownload: () => void;
  onRestart: () => void;
}

export function UpdateRequiredModal({
  visible,
  stage,
  errorMsg,
  onDownload,
  onRestart,
}: UpdateRequiredModalProps) {
  const { palette } = useAppTheme();

  if (!visible) return null;

  const isBusy = stage === 'downloading' || stage === 'installing';
  const isInstalled = stage === 'installed';

  const iconName = isInstalled
    ? 'checkmark-circle-outline'
    : isBusy
      ? 'sync-outline'
      : 'cloud-download-outline';

  const titleText = isInstalled
    ? 'Update Installed!'
    : stage === 'installing'
      ? 'Installing Update'
      : stage === 'downloading'
        ? 'Downloading Update'
        : 'Update Required';

  const subtitleText = isInstalled
    ? 'Cadence v1.0.2 has been installed. Tap Restart Now to open the updated app.'
    : stage === 'installing'
      ? 'Applying the latest version — your saved timetable stays intact.'
      : stage === 'downloading'
        ? 'Fetching Cadence v1.0.2 over the air...'
        : 'A new version of Cadence (v1.0.2) is available. Please download and install the update to continue — your saved timetable stays intact.';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        // Obligatory when an update is available: ignore back button
      }}>
      <Animated.View entering={FadeIn.duration(180)} style={styles.backdrop}>
        <Animated.View
          entering={SlideInDown.duration(240).easing(Easing.out(Easing.cubic))}
          style={[
            styles.card,
            {
              backgroundColor: palette.canvas,
              borderColor: palette.border,
            },
          ]}>
          <View
            style={[
              styles.iconCircle,
              {
                backgroundColor: isInstalled
                  ? 'rgba(24, 198, 144, 0.14)'
                  : palette.surfaceSoft,
              },
            ]}>
            <Ionicons
              name={iconName}
              size={28}
              color={isInstalled ? '#18C690' : palette.ink}
            />
          </View>

          <Text style={[styles.title, { color: palette.ink }]}>
            {titleText}
          </Text>
          <Text style={[styles.subtitle, { color: palette.inkMuted }]}>
            {subtitleText}
          </Text>

          {!isInstalled ? (
            <View
              style={[
                styles.whatsNewBox,
                {
                  backgroundColor: palette.surfaceSoft,
                  borderColor: palette.border,
                },
              ]}>
              <Text style={[styles.whatsNewTitle, { color: palette.ink }]}>
                What&apos;s New in v1.0.2
              </Text>
              <Text style={[styles.whatsNewItem, { color: palette.inkMuted }]}>
                • Classes &amp; uploaded timetables now repeat weekly until deleted
              </Text>
              <Text style={[styles.whatsNewItem, { color: palette.inkMuted }]}>
                • Reminders stay one-time and clear once completed
              </Text>
              <Text style={[styles.whatsNewItem, { color: palette.inkMuted }]}>
                • Active reminders count now tracks your rolling 7-day plan
              </Text>
              <Text style={[styles.whatsNewItem, { color: palette.inkMuted }]}>
                • Smoother, instant open when tapping a notification
              </Text>
            </View>
          ) : null}

          {errorMsg ? (
            <View
              style={[
                styles.errorBox,
                { backgroundColor: palette.surfaceSoft },
              ]}>
              <Text style={[styles.errorText, { color: palette.danger }]}>
                {errorMsg}
              </Text>
            </View>
          ) : null}

          <TouchableOpacity
            activeOpacity={0.85}
            disabled={isBusy}
            onPress={isInstalled ? onRestart : onDownload}
            style={[
              styles.downloadBtn,
              { backgroundColor: palette.activePill },
              isBusy && styles.downloadBtnDisabled,
            ]}>
            {isBusy ? (
              <>
                <ActivityIndicator
                  size="small"
                  color={palette.activePillText}
                />
                <Text
                  style={[
                    styles.downloadBtnText,
                    { color: palette.activePillText },
                  ]}>
                  {stage === 'installing'
                    ? 'Installing Update...'
                    : 'Downloading Update...'}
                </Text>
              </>
            ) : isInstalled ? (
              <>
                <Ionicons
                  name="refresh-outline"
                  size={18}
                  color={palette.activePillText}
                />
                <Text
                  style={[
                    styles.downloadBtnText,
                    { color: palette.activePillText },
                  ]}>
                  Restart Now
                </Text>
              </>
            ) : (
              <>
                <Ionicons
                  name="cloud-download-outline"
                  size={18}
                  color={palette.activePillText}
                />
                <Text
                  style={[
                    styles.downloadBtnText,
                    { color: palette.activePillText },
                  ]}>
                  Download & Install Update
                </Text>
              </>
            )}
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 22, 21, 0.6)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  card: {
    borderRadius: 28,
    padding: 24,
    borderWidth: 1,
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 19.5,
    textAlign: 'center',
  },
  whatsNewBox: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  whatsNewTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
  },
  whatsNewItem: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  errorBox: {
    width: '100%',
    borderRadius: 12,
    padding: 10,
  },
  errorText: {
    fontSize: 12.5,
    textAlign: 'center',
  },
  downloadBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: CardRadii.pill,
    paddingVertical: 14,
    marginTop: 4,
  },
  downloadBtnDisabled: {
    opacity: 0.75,
  },
  downloadBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
  },
});
