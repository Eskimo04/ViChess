import { ScrollView, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { ListSection } from '@/components/ui/List';
import { ScrollScreen } from '@/components/ui/Screen';
import { Segmented } from '@/components/ui/Segmented';
import { Tap } from '@/components/ui/Tap';
import { AppText } from '@/components/ui/Text';
import { haptic } from '@/lib/feedback';
import { useSettings, type AppearanceMode } from '@/state/settings';
import { radius, spacing, useAppTheme } from '@/theme';
import { ACCENTS, DARK_THEMES, LIGHT_THEMES, readableTextOn, type BaseTheme } from '@/theme/palettes';

const MODES: { value: AppearanceMode; label: string }[] = [
  { value: 'system', label: 'Automatic' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function AppearanceScreen() {
  const appearance = useSettings((s) => s.appearance);
  const lightTheme = useSettings((s) => s.lightTheme);
  const darkTheme = useSettings((s) => s.darkTheme);
  const accent = useSettings((s) => s.accent);
  const set = useSettings((s) => s.set);
  const accentName = ACCENTS.find((item) => item.id === accent)?.name ?? ACCENTS[0].name;

  return (
    <ScrollScreen>
      <ListSection
        title="Appearance"
        footer="Automatic follows the light or dark setting of your phone."
      >
        <View style={styles.padded}>
          <Segmented options={MODES} value={appearance} onChange={(value) => set({ appearance: value })} />
        </View>
      </ListSection>

      <ThemePicker
        title="Light theme"
        themes={LIGHT_THEMES}
        selected={lightTheme}
        onSelect={(id) => set({ lightTheme: id, appearance: appearance === 'dark' ? 'light' : appearance })}
      />
      <ThemePicker
        title="Dark theme"
        themes={DARK_THEMES}
        selected={darkTheme}
        onSelect={(id) => set({ darkTheme: id, appearance: appearance === 'light' ? 'dark' : appearance })}
      />

      <ListSection title={`Accent color · ${accentName}`}>
        <View style={[styles.padded, styles.accents]}>
          {ACCENTS.map((item) => {
            const selected = item.id === accent;
            return (
              <View key={item.id} style={styles.accentCell}>
                <Tap
                  onPress={() => {
                    haptic('selection');
                    set({ accent: item.id });
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={item.name}
                  style={[styles.accent, { backgroundColor: item.color }]}
                  ripple={false}
                >
                  {selected ? (
                    <Icon ios="checkmark" md="check" size={20} color={readableTextOn(item.color)} weight="bold" />
                  ) : null}
                </Tap>
              </View>
            );
          })}
        </View>
      </ListSection>
    </ScrollScreen>
  );
}

interface PickerProps {
  title: string;
  themes: BaseTheme[];
  selected: string;
  onSelect: (id: string) => void;
}

function ThemePicker({ title, themes, selected, onSelect }: PickerProps) {
  return (
    <ListSection title={title}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.themes}>
        {themes.map((theme) => (
          <ThemeSwatch
            key={theme.id}
            theme={theme}
            selected={theme.id === selected}
            onPress={() => {
              haptic('selection');
              onSelect(theme.id);
            }}
          />
        ))}
      </ScrollView>
    </ListSection>
  );
}

/** A small mock screen drawn with the theme's colors. */
function ThemeSwatch({ theme, selected, onPress }: { theme: BaseTheme; selected: boolean; onPress: () => void }) {
  const { colors } = useAppTheme();
  const c = theme.colors;
  return (
    <Tap
      onPress={onPress}
      ripple={false}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={theme.name}
      style={styles.swatchWrap}
    >
      <View
        style={[
          styles.swatch,
          { backgroundColor: c.background, borderColor: selected ? colors.accent : colors.border },
          selected ? styles.swatchSelected : null,
        ]}
      >
        <View style={[styles.mockCard, { backgroundColor: c.surface }]}>
          <View style={[styles.mockLine, { backgroundColor: c.text, width: '70%' }]} />
          <View style={[styles.mockLine, { backgroundColor: c.textSecondary, width: '45%' }]} />
        </View>
        <View style={[styles.mockCard, { backgroundColor: c.surface }]}>
          <View style={[styles.mockLine, { backgroundColor: c.text, width: '55%' }]} />
          <View style={[styles.mockPill, { backgroundColor: colors.accent }]} />
        </View>
      </View>
      <View style={styles.swatchLabel}>
        {selected ? <Icon ios="checkmark.circle.fill" md="check_circle" size={14} color={colors.accent} /> : null}
        <AppText variant="footnote" weight={selected ? '700' : '500'} tone={selected ? 'primary' : 'secondary'}>
          {theme.name}
        </AppText>
      </View>
    </Tap>
  );
}

const styles = StyleSheet.create({
  padded: {
    padding: spacing.md,
  },
  themes: {
    padding: spacing.md,
    gap: spacing.md,
  },
  swatchWrap: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  swatch: {
    width: 104,
    height: 128,
    borderRadius: radius.md,
    borderWidth: 1,
    padding: 8,
    gap: 6,
  },
  swatchSelected: {
    borderWidth: 2.5,
  },
  mockCard: {
    borderRadius: 6,
    padding: 7,
    gap: 5,
  },
  mockLine: {
    height: 5,
    borderRadius: 3,
  },
  mockPill: {
    marginTop: 2,
    width: 34,
    height: 10,
    borderRadius: 5,
  },
  swatchLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  // Six even columns: the 12 accents make two full rows on any width.
  accents: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: spacing.md,
  },
  accentCell: {
    width: '16.666%',
    alignItems: 'center',
  },
  accent: {
    width: '86%',
    maxWidth: 44,
    aspectRatio: 1,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
