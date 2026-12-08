import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { radius, spacing, useAppTheme } from '@/theme';
import { Icon } from './Icon';
import type { MenuProps } from './Menu';
import { Tap } from './Tap';
import { AppText } from './Text';

export type { MenuItem, MenuProps } from './Menu';

const MENU_WIDTH = 240;

/** Web fallback: a small anchored pop-over. */
export function Menu({ items, onSelect, title, children, style, accessibilityLabel }: MenuProps) {
  const { colors } = useAppTheme();
  const window = useWindowDimensions();
  const anchor = useRef<ComponentRef<typeof Pressable>>(null);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);

  const open = () => {
    anchor.current?.measureInWindow((x, y, width, height) => {
      const left = Math.min(Math.max(spacing.sm, x + width - MENU_WIDTH), window.width - MENU_WIDTH - spacing.sm);
      setPosition({ x: left, y: y + height + 4 });
    });
  };

  return (
    <>
      <Pressable
        ref={anchor}
        onPress={open}
        style={style}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title ?? 'Menu'}
      >
        {children}
      </Pressable>
      <Modal visible={!!position} transparent animationType="fade" onRequestClose={() => setPosition(null)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setPosition(null)} accessibilityLabel="Close menu">
          {position ? (
            <View
              style={[
                styles.menu,
                {
                  left: position.x,
                  top: position.y,
                  backgroundColor: colors.surfaceRaised,
                  borderColor: colors.border,
                },
              ]}
            >
              {title ? (
                <AppText variant="caption" tone="secondary" style={styles.title}>
                  {title}
                </AppText>
              ) : null}
              {items.map((item) => (
                <Tap
                  key={item.key}
                  disabled={item.disabled}
                  onPress={() => {
                    setPosition(null);
                    onSelect(item.key);
                  }}
                  style={styles.item}
                  pressedStyle={{ backgroundColor: colors.surfaceAlt }}
                >
                  {item.icon ? (
                    <Icon
                      ios={item.icon.ios}
                      md={item.icon.md}
                      size={18}
                      color={item.destructive ? colors.danger : colors.textSecondary}
                    />
                  ) : null}
                  <AppText variant="callout" tone={item.destructive ? 'danger' : 'primary'} style={styles.label}>
                    {item.label}
                  </AppText>
                  {item.checked ? <Icon ios="checkmark" md="check" size={16} color={colors.accent} /> : null}
                </Tap>
              ))}
            </View>
          ) : null}
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  menu: {
    position: 'absolute',
    width: MENU_WIDTH,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing.xs,
    boxShadow: '0 10px 30px rgba(0,0,0,0.25)',
  },
  title: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  label: {
    flex: 1,
  },
});
