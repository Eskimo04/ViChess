import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAppTheme } from '@/theme';
import { IconButton } from './Button';
import type { IconName } from './Icon';
import { Icon } from './Icon';
import { Menu } from './Menu';

export interface HeaderAction {
  key: string;
  label: string;
  icon: IconName;
  onPress: () => void;
  disabled?: boolean;
  /** Put the action in the "more" menu instead of the header bar. */
  inMenu?: boolean;
  destructive?: boolean;
  checked?: boolean;
}

export interface HeaderActionsProps {
  actions: HeaderAction[];
  /** Icon of the menu button; "more" by default. */
  menuIcon?: IconName;
  menuLabel?: string;
}

const MORE: IconName = { ios: 'ellipsis', md: 'more_vert' };

/** Buttons at the right of the screen's header (Android and web). */
export function HeaderActions({ actions, menuIcon = MORE, menuLabel = 'More' }: HeaderActionsProps) {
  const { colors } = useAppTheme();
  const bar = actions.filter((action) => !action.inMenu);
  const menu = actions.filter((action) => action.inMenu);
  const headerRight = () => (
    <View style={styles.row}>
      {bar.map((action) => (
        <IconButton
          key={action.key}
          icon={action.icon}
          onPress={action.onPress}
          disabled={action.disabled}
          accessibilityLabel={action.label}
          size={40}
        />
      ))}
      {menu.length ? (
        <Menu
          accessibilityLabel={menuLabel}
          items={menu.map((action) => ({
            key: action.key,
            label: action.label,
            icon: action.icon,
            destructive: action.destructive,
            disabled: action.disabled,
            checked: action.checked,
          }))}
          onSelect={(key) => menu.find((action) => action.key === key)?.onPress()}
        >
          <View style={styles.more}>
            <Icon ios={menuIcon.ios} md={menuIcon.md} size={22} color={colors.text} />
          </View>
        </Menu>
      ) : null}
    </View>
  );
  return <Stack.Screen options={{ headerRight }} />;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  more: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
