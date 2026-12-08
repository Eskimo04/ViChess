import { Stack } from 'expo-router';

import type { HeaderActionsProps } from './HeaderActions';

export type { HeaderAction, HeaderActionsProps } from './HeaderActions';

/** Native bar button items and an overflow menu (iOS). */
export function HeaderActions({ actions, menuIcon, menuLabel = 'More' }: HeaderActionsProps) {
  const bar = actions.filter((action) => !action.inMenu);
  const menu = actions.filter((action) => action.inMenu);
  return (
    <Stack.Toolbar placement="right">
      {bar.map((action) => (
        <Stack.Toolbar.Button
          key={action.key}
          icon={action.icon.ios}
          onPress={action.onPress}
          disabled={action.disabled}
          accessibilityLabel={action.label}
        />
      ))}
      {menu.length ? (
        <Stack.Toolbar.Menu icon={menuIcon?.ios ?? 'ellipsis'} accessibilityLabel={menuLabel}>
          {menu.map((action) => (
            <Stack.Toolbar.MenuAction
              key={action.key}
              icon={action.icon.ios}
              onPress={action.onPress}
              disabled={action.disabled}
              destructive={action.destructive}
              isOn={action.checked}
            >
              {action.label}
            </Stack.Toolbar.MenuAction>
          ))}
        </Stack.Toolbar.Menu>
      ) : null}
    </Stack.Toolbar>
  );
}
