import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAppTheme } from '@/theme';
import { ACCENTS } from '@/theme/palettes';
import { AppText } from './Text';

interface Props {
  name: string;
  uri?: string;
  size?: number;
  /** Small badge in the corner (e.g. the platform). */
  badgeColor?: string;
}

const colorFor = (name: string) => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return ACCENTS[Math.abs(hash) % ACCENTS.length].color;
};

export function Avatar({ name, uri, size = 40, badgeColor }: Props) {
  const { colors } = useAppTheme();
  const [failedUri, setFailedUri] = useState<string | undefined>();
  const failed = !!uri && failedUri === uri;
  const initials = name.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?';
  return (
    <View style={{ width: size, height: size }}>
      {uri && !failed ? (
        <Image
          source={{ uri }}
          style={[styles.image, { width: size, height: size, borderRadius: size / 2 }]}
          onError={() => setFailedUri(uri)}
          transition={150}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View
          style={[
            styles.fallback,
            { width: size, height: size, borderRadius: size / 2, backgroundColor: colorFor(name) },
          ]}
        >
          <AppText color="#FFFFFF" weight="700" style={{ fontSize: size * 0.38 }}>
            {initials}
          </AppText>
        </View>
      )}
      {badgeColor ? (
        <View
          style={[
            styles.badge,
            {
              width: size * 0.34,
              height: size * 0.34,
              borderRadius: size * 0.17,
              backgroundColor: badgeColor,
              borderColor: colors.surface,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  image: {
    backgroundColor: 'rgba(127,127,127,0.2)',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    borderWidth: 2,
  },
});
