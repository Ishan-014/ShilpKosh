import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Linking, Platform } from 'react-native';
import { media } from './api';

/** Downloads one of our server images and opens the native share sheet (WhatsApp, Instagram, print…). */
export async function shareImage(url: string, filename: string) {
  const full = media(url)!;
  if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) {
    await Linking.openURL(full);
    return;
  }
  const file = await File.downloadFileAsync(full, new File(Paths.cache, filename), { idempotent: true });
  await Sharing.shareAsync(file.uri, { mimeType: 'image/jpeg', dialogTitle: 'ShilpKosh' });
}
