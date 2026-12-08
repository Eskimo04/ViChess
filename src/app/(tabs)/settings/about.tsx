import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ListRow, ListSection } from '@/components/ui/List';
import { ScrollScreen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/Text';
import { CHESSKIT_URL, LICENSE_NAME, SOURCE_URL, STOCKFISH_URL } from '@/config';
import { useEngineState } from '@/hooks/useEngineState';
import { spacing } from '@/theme';
import { PIECE_SET_CREDITS, PIECE_SET_IDS, pieceSetName } from '@/theme/pieces';

const open = (url: string) => void WebBrowser.openBrowserAsync(url);

export default function AboutScreen() {
  const engine = useEngineState();
  const sourceUrl = SOURCE_URL;
  const [showPieces, setShowPieces] = useState(false);
  const version = Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '1.0.0';
  const build = Application.nativeBuildVersion;

  return (
    <ScrollScreen>
      <View style={styles.hero}>
        <Image source={require('@/assets/images/icon.png')} style={styles.icon} accessibilityIgnoresInvertColors />
        <AppText variant="title">ViChess</AppText>
        <AppText variant="subhead" tone="secondary">
          Version {version}
          {build && build !== version ? ` (${build})` : ''}
        </AppText>
        <AppText variant="callout" tone="secondary" align="center" style={styles.blurb}>
          A free, open-source chess companion: review your games with Stockfish on your phone, play the computer and
          train the openings you actually play.
        </AppText>
      </View>

      <ListSection title="Open source" footer={`ViChess is free software under the ${LICENSE_NAME}.`}>
        {sourceUrl ? (
          <ListRow
            icon={{ ios: 'chevron.left.forwardslash.chevron.right', md: 'code' }}
            iconColor="#24292F"
            title="Source code"
            onPress={() => open(sourceUrl)}
          />
        ) : null}
        <ListRow
          icon={{ ios: 'heart.fill', md: 'favorite' }}
          iconColor="#E5484D"
          title="Based on Chesskit"
          subtitle="By GuillaumeSD · AGPL-3.0"
          onPress={() => open(CHESSKIT_URL)}
        />
        <ListRow
          icon={{ ios: 'cpu', md: 'memory' }}
          iconColor="#30B45F"
          title={engine.idName ?? engine.label}
          subtitle="By the Stockfish developers · GPL-3.0"
          onPress={() => open(STOCKFISH_URL)}
        />
      </ListSection>

      <ListSection
        title="Services"
        footer="Games are read from the public Chess.com and Lichess APIs. The opening explorer and cloud evaluations come from Lichess."
      >
        <ListRow title="Chess.com Published-Data API" onPress={() => open('https://www.chess.com/news/view/published-data-api')} />
        <ListRow title="Lichess API" onPress={() => open('https://lichess.org/api')} />
      </ListSection>

      <ListSection title="Artwork & sounds" footer="Move sounds come from Lichess (AGPL-3.0).">
        <ListRow
          title="Piece set credits"
          value={showPieces ? undefined : `${PIECE_SET_IDS.length} sets`}
          chevron={false}
          right={undefined}
          onPress={() => setShowPieces(!showPieces)}
        />
        {showPieces
          ? PIECE_SET_IDS.map((id) => {
              const credit = PIECE_SET_CREDITS[id];
              return (
                <ListRow
                  key={id}
                  title={pieceSetName(id)}
                  subtitle={credit ? `${credit.author} · ${credit.license}` : undefined}
                />
              );
            })
          : null}
      </ListSection>
    </ScrollScreen>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingTop: spacing.md,
  },
  icon: {
    width: 84,
    height: 84,
    borderRadius: 20,
    marginBottom: spacing.sm,
  },
  blurb: {
    marginTop: spacing.sm,
    maxWidth: 380,
  },
});
