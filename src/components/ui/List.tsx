import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Platform, StyleSheet, Switch, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, spacing, useAppTheme } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Tap } from './Tap';
import { AppText } from './Text';

interface SectionProps {
  title?: string;
  footer?: ReactNode;
  /** Shown at the right of the title, e.g. a "See all" button. */
  action?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Grouped, rounded list section with hairline separators. */
export function ListSection({ title, footer, action, children, style }: SectionProps) {
  const { colors } = useAppTheme();
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <View style={style}>
      {title || action ? (
        <View style={styles.header}>
          {title ? (
            <AppText variant="footnote" tone="secondary" weight="600" style={styles.headerText}>
              {Platform.OS === 'ios' ? title.toUpperCase() : title}
            </AppText>
          ) : (
            <View />
          )}
          {action}
        </View>
      ) : null}
      <View style={[styles.group, { backgroundColor: colors.surface }]}>
        {items.map((item, index) => (
          <Fragment key={item.key ?? index}>
            {index > 0 ? (
              <View style={[styles.separator, { backgroundColor: colors.separator }]} />
            ) : null}
            {item}
          </Fragment>
        ))}
      </View>
      {typeof footer === 'string' ? (
        <AppText variant="footnote" tone="secondary" style={styles.footer}>
          {footer}
        </AppText>
      ) : (
        footer
      )}
    </View>
  );
}

export interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Right-aligned value text. */
  value?: string;
  icon?: IconName;
  /** Background of the icon tile; defaults to the accent color. */
  iconColor?: string;
  /** Custom content on the left (avatar, board, ...). Replaces `icon`. */
  left?: ReactNode;
  /** Custom content on the right. Replaces `value` and the chevron. */
  right?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  chevron?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  /** Check mark at the right, for pickers. */
  checked?: boolean;
  subtitleLines?: number;
}

export function ListRow({
  title,
  subtitle,
  value,
  icon,
  iconColor,
  left,
  right,
  onPress,
  onLongPress,
  chevron,
  destructive,
  disabled,
  checked,
  subtitleLines = 2,
}: ListRowProps) {
  const { colors } = useAppTheme();
  const showChevron = chevron ?? (!!onPress && !right && checked === undefined);
  const content = (
    <View style={[styles.row, disabled ? styles.disabled : null]}>
      {left ??
        (icon ? (
          <View style={[styles.iconTile, { backgroundColor: iconColor ?? colors.accent }]}>
            <Icon ios={icon.ios} md={icon.md} size={17} color="#FFFFFF" />
          </View>
        ) : null)}
      <View style={styles.texts}>
        <AppText variant="body" numberOfLines={1} tone={destructive ? 'danger' : 'primary'}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="footnote" tone="secondary" numberOfLines={subtitleLines}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right ??
        (value ? (
          <AppText variant="body" tone="secondary" numberOfLines={1} style={styles.value}>
            {value}
          </AppText>
        ) : null)}
      {checked ? <Icon ios="checkmark" md="check" size={18} color={colors.accent} weight="semibold" /> : null}
      {showChevron ? (
        <Icon ios="chevron.right" md="chevron_right" size={15} color={colors.textTertiary} weight="semibold" />
      ) : null}
    </View>
  );
  if (!onPress && !onLongPress) return content;
  return (
    <Tap onPress={onPress} onLongPress={onLongPress} disabled={disabled} accessibilityRole="button">
      {content}
    </Tap>
  );
}

interface SwitchRowProps extends Omit<ListRowProps, 'right' | 'onPress' | 'chevron' | 'value'> {
  value: boolean;
  onValueChange: (value: boolean) => void;
}

// White thumb on the accent track. iOS already draws it; Android and the web
// default to their own theme color (teal on the web).
const THUMB_PROPS =
  Platform.OS === 'ios'
    ? {}
    : Platform.OS === 'web'
      ? ({ thumbColor: '#FFFFFF', activeThumbColor: '#FFFFFF' } as object)
      : { thumbColor: '#FFFFFF' };

export function SwitchRow({ value, onValueChange, disabled, ...props }: SwitchRowProps) {
  const { colors, dark } = useAppTheme();
  // iOS keeps its native off track; elsewhere a gray fill like iOS's.
  const offTrack =
    Platform.OS === 'ios' ? undefined : dark ? 'rgba(120,120,128,0.42)' : 'rgba(120,120,128,0.28)';
  return (
    <ListRow
      {...props}
      disabled={disabled}
      right={
        <Switch
          value={value}
          onValueChange={onValueChange}
          disabled={disabled}
          trackColor={{ true: colors.accent, false: offTrack }}
          {...THUMB_PROPS}
          accessibilityLabel={props.title}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  headerText: {
    letterSpacing: 0.3,
  },
  group: {
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: spacing.lg,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    gap: spacing.md,
  },
  disabled: {
    opacity: 0.45,
  },
  iconTile: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The title keeps its width; the value truncates first (shrink weight is
  // flexShrink × width), down to a minimum that still shows a few letters.
  texts: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
    gap: 2,
  },
  value: {
    flexShrink: 100,
    minWidth: 56,
    maxWidth: '55%',
    textAlign: 'right',
  },
});
