import { TabList, TabSlot, TabTrigger, Tabs, type TabListProps, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/ui/Icon';
import { AppText } from '@/components/ui/Text';
import { useAppTheme } from '@/theme';

const TABS = [
  { name: '(home)', href: '/', label: 'Home', icon: { ios: 'house.fill', md: 'home' } },
  { name: 'analyze', href: '/analyze', label: 'Analyze', icon: { ios: 'chart.xyaxis.line', md: 'monitoring' } },
  { name: 'play', href: '/play', label: 'Play', icon: { ios: 'crown.fill', md: 'chess' } },
  { name: 'openings', href: '/openings', label: 'Openings', icon: { ios: 'book.closed.fill', md: 'menu_book' } },
  { name: 'settings', href: '/settings', label: 'Settings', icon: { ios: 'gearshape.fill', md: 'settings' } },
] as const satisfies readonly { name: string; href: string; label: string; icon: IconName }[];

/** Web: a bottom bar like the phone app's. */
export function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={styles.slot} />
      <TabList asChild>
        <TabBar>
          {TABS.map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
              <TabButton label={tab.label} icon={tab.icon} />
            </TabTrigger>
          ))}
        </TabBar>
      </TabList>
    </Tabs>
  );
}

function TabBar(props: TabListProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      {...props}
      style={[
        styles.bar,
        { backgroundColor: colors.surface, borderTopColor: colors.separator, paddingBottom: insets.bottom },
      ]}
    />
  );
}

function TabButton({
  label,
  icon,
  isFocused,
  ref: _ref,
  ...props
}: TabTriggerSlotProps & { label: string; icon: IconName }) {
  const { colors } = useAppTheme();
  const color = isFocused ? colors.accent : colors.textSecondary;
  return (
    <Pressable {...props} style={styles.button} accessibilityRole="tab" accessibilityState={{ selected: isFocused }}>
      <View style={[styles.pill, isFocused ? { backgroundColor: colors.accentSoft } : null]}>
        <Icon ios={icon.ios} md={icon.md} size={22} color={color} />
      </View>
      <AppText variant="caption" color={isFocused ? colors.text : colors.textSecondary} weight={isFocused ? '700' : '500'}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  slot: {
    flex: 1,
  },
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
  },
  button: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: 4,
  },
  pill: {
    width: 56,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
