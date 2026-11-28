import {
  checkForUpdateAsync,
  fetchUpdateAsync,
  isEnabled,
  reloadAsync,
} from 'expo-updates';
import { Platform } from 'react-native';

/**
 * Checks whether an OTA update is available without downloading it.
 * Never throws or blocks when offline.
 */
export async function checkUpdateAvailable(): Promise<boolean> {
  if (Platform.OS === 'web' || __DEV__ || !isEnabled) {
    return false;
  }

  try {
    const check = await checkForUpdateAsync();
    return Boolean(check.isAvailable);
  } catch {
    return false;
  }
}

export type UpdateInstallStage =
  | 'idle'
  | 'downloading'
  | 'installing'
  | 'installed';

/**
 * Downloads the OTA update (if not already pending) without reloading yet.
 */
export async function downloadUpdateBundle(
  alreadyPending = false
): Promise<void> {
  if (!alreadyPending) {
    await fetchUpdateAsync();
  }
}

/**
 * Reloads the app to apply the downloaded OTA update.
 */
export async function applyDownloadedUpdate(): Promise<void> {
  await reloadAsync();
}

/**
 * Downloads (if not already pending) and applies the OTA update immediately.
 */
export async function downloadAndInstallUpdate(
  alreadyPending = false
): Promise<void> {
  await downloadUpdateBundle(alreadyPending);
  await applyDownloadedUpdate();
}
