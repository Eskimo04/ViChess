import { MenuView, type MenuAction } from '@expo/ui/community/menu';
import type { ReactNode } from 'react';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme } from '@/theme';
import type { IconName } from './Icon';

export interface MenuItem {
  key: string;
  label: string;
  icon?: IconName;
  destructive?: boolean;
  disabled?: boolean;
  /** Shows a check mark when true. */
  checked?: boolean;
}

export interface MenuProps {
  items: MenuItem[];
  onSelect: (key: string) => void;
  title?: string;
  /** The trigger. Use plain views: the menu handles the tap. */
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/** Native pop-up menu (SwiftUI on iOS, Compose on Android). */
export function Menu({ items, onSelect, title, children, style }: MenuProps) {
  const { dark } = useAppTheme();
  const actions: MenuAction[] = items.map((item) => ({
    id: item.key,
    title: item.label,
    image: Platform.OS === 'ios' ? item.icon?.ios : undefined,
    state: item.checked === undefined ? undefined : item.checked ? 'on' : 'off',
    attributes: { destructive: item.destructive, disabled: item.disabled },
  }));
  return (
    <MenuView
      actions={actions}
      title={title}
      colorScheme={dark ? 'dark' : 'light'}
      onPressAction={({ nativeEvent }) => onSelect(nativeEvent.event)}
      style={style}
    >
      {children}
    </MenuView>
  );
}
