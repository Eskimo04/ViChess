import { Platform } from 'react-native';

import { useAppTheme } from '@/theme';

/** Options for the stacks inside the tabs: large titles and a see-through header on iOS. */
export function useTabStackOptions() {
  const { colors, dark } = useAppTheme();
  const ios = Platform.OS === 'ios';
  return {
    headerLargeTitle: ios,
    headerTransparent: ios,
    headerBlurEffect: dark ? ('systemChromeMaterialDark' as const) : ('systemChromeMaterial' as const),
    headerLargeTitleShadowVisible: false,
    headerShadowVisible: false,
    headerLargeStyle: { backgroundColor: ios ? 'transparent' : colors.background },
    headerStyle: { backgroundColor: ios ? 'transparent' : colors.background },
    headerTitleStyle: { color: colors.text },
    headerLargeTitleStyle: { color: colors.text },
    headerTintColor: colors.accent,
    headerBackButtonDisplayMode: 'minimal' as const,
    contentStyle: { backgroundColor: colors.background },
  };
}

/** Options for full-screen pages pushed over the tabs. */
export function usePageStackOptions() {
  const { colors } = useAppTheme();
  return {
    headerShadowVisible: false,
    headerStyle: { backgroundColor: colors.background },
    headerTitleStyle: { color: colors.text },
    headerTintColor: colors.accent,
    headerBackButtonDisplayMode: 'minimal' as const,
    contentStyle: { backgroundColor: colors.background },
  };
}
