import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { getSettings } from '@/state/settings';

// Sounds from Lichess (AGPL-3.0), as in Chesskit.
const SOURCES = {
  move: require('@/assets/sounds/move.mp3'),
  capture: require('@/assets/sounds/capture.mp3'),
  error: require('@/assets/sounds/error.mp3'),
} as const;

export type SoundName = keyof typeof SOURCES;

const players: Partial<Record<SoundName, AudioPlayer>> = {};
let audioModeSet = false;

const getPlayer = (name: SoundName): AudioPlayer | null => {
  try {
    if (!audioModeSet) {
      audioModeSet = true;
      // Respect the silent switch and never pause the user's music.
      void setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(
        () => undefined,
      );
    }
    players[name] ??= createAudioPlayer(SOURCES[name]);
    return players[name] ?? null;
  } catch {
    return null;
  }
};

export function playSound(name: SoundName) {
  if (!getSettings().sounds) return;
  const player = getPlayer(name);
  if (!player) return;
  try {
    void player.seekTo(0);
    player.play();
  } catch {
    // Audio is best effort.
  }
}

/** Loads the sounds ahead of the first move so it plays without delay. */
export function preloadSounds() {
  if (!getSettings().sounds) return;
  (Object.keys(SOURCES) as SoundName[]).forEach((name) => getPlayer(name));
}

export type HapticKind = 'selection' | 'light' | 'medium' | 'success' | 'warning' | 'error';

export function haptic(kind: HapticKind = 'light') {
  if (Platform.OS === 'web' || !getSettings().haptics) return;
  const run = () => {
    switch (kind) {
      case 'selection':
        return Haptics.selectionAsync();
      case 'light':
        return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      case 'medium':
        return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      case 'success':
        return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      case 'warning':
        return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      case 'error':
        return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };
  void run()?.catch(() => undefined);
}

/** Sound + haptic for a move that was just played on the board. */
export function moveFeedback(move: { captured?: string; san?: string } | null, illegal = false) {
  if (illegal || !move) {
    playSound('error');
    haptic('error');
    return;
  }
  playSound(move.captured ? 'capture' : 'move');
  haptic(move.san?.includes('+') || move.san?.includes('#') ? 'medium' : 'light');
}
