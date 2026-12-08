import { SymbolView, type AndroidSymbol, type SFSymbol, type SymbolWeight } from 'expo-symbols';
import type { ColorValue, StyleProp, ViewStyle } from 'react-native';

export interface IconName {
  /** SF Symbol (iOS). */
  ios: SFSymbol;
  /** Material Symbol (Android and web). */
  md: AndroidSymbol;
}

export interface IconProps extends IconName {
  size?: number;
  color?: ColorValue;
  /** iOS only; Android and web use the regular weight. */
  weight?: SymbolWeight;
  style?: StyleProp<ViewStyle>;
}

/** Platform icon: SF Symbols on iOS, Material Symbols elsewhere. */
export function Icon({ ios, md, size = 22, color, weight, style }: IconProps) {
  return (
    <SymbolView
      name={{ ios, android: md, web: md }}
      size={size}
      tintColor={color}
      weight={weight}
      style={style}
    />
  );
}
