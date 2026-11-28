import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { C, R, SP, shadow } from '@/constants/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Screen({
  children,
  style,
  edges = ['top'],
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  edges?: Edge[];
}) {
  return (
    <SafeAreaView style={[{ flex: 1, backgroundColor: C.bg }, style]} edges={edges}>
      {children}
    </SafeAreaView>
  );
}

type Variant = 'h1' | 'h2' | 'h3' | 'body' | 'small' | 'label';
const textStyles: Record<Variant, TextStyle> = {
  h1: { fontSize: 28, fontWeight: '800', color: C.text, letterSpacing: -0.3 },
  h2: { fontSize: 21, fontWeight: '800', color: C.text },
  h3: { fontSize: 17, fontWeight: '700', color: C.text },
  body: { fontSize: 15, color: C.text, lineHeight: 22 },
  small: { fontSize: 13, color: C.muted, lineHeight: 18 },
  label: { fontSize: 13, fontWeight: '700', color: C.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
};

export function Txt({ variant = 'body', style, ...rest }: TextProps & { variant?: Variant }) {
  return <Text {...rest} style={[textStyles[variant], style]} />;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  style,
  size = 'md',
}: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  size?: 'sm' | 'md' | 'lg';
}) {
  const palette = {
    primary: { bg: C.primary, fg: C.white, border: C.primary },
    secondary: { bg: C.primarySoft, fg: C.primaryDark, border: C.primarySoft },
    ghost: { bg: 'transparent', fg: C.primary, border: C.border },
    danger: { bg: C.redSoft, fg: C.red, border: C.redSoft },
    dark: { bg: C.text, fg: C.white, border: C.text },
  }[variant];
  const pad = size === 'lg' ? 18 : size === 'sm' ? 8 : 13;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          paddingVertical: pad,
          paddingHorizontal: size === 'sm' ? 12 : 18,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={size === 'sm' ? 16 : 20} color={palette.fg} />}
          <Text style={{ color: palette.fg, fontWeight: '700', fontSize: size === 'lg' ? 17 : size === 'sm' ? 13 : 15 }}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [styles.card, { opacity: pressed ? 0.9 : 1 }, style]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Chip({
  label,
  active,
  onPress,
  icon,
  dark,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  icon?: IconName;
  dark?: boolean;
}) {
  const bg = active ? C.primary : dark ? 'rgba(0,0,0,0.35)' : C.card;
  const fg = active ? C.white : dark ? C.white : C.text;
  return (
    <Pressable onPress={onPress} style={[styles.chip, { backgroundColor: bg, borderColor: active ? C.primary : dark ? 'transparent' : C.border }]}>
      {icon && <Ionicons name={icon} size={14} color={fg} />}
      <Text style={{ color: fg, fontWeight: '600', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

export function Input({ label, style, ...rest }: TextInputProps & { label?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Txt variant="small" style={{ fontWeight: '600', color: C.text }}>{label}</Txt> : null}
      <TextInput placeholderTextColor="#B7A595" {...rest} style={[styles.input, rest.multiline && { minHeight: 90, textAlignVertical: 'top' }, style]} />
    </View>
  );
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'green' | 'amber' | 'red' | 'blue' }) {
  const t = {
    neutral: { bg: '#F1E7DA', fg: C.muted },
    green: { bg: C.greenSoft, fg: C.green },
    amber: { bg: C.accentSoft, fg: '#92400E' },
    red: { bg: C.redSoft, fg: C.red },
    blue: { bg: C.indigoSoft, fg: C.indigo },
  }[tone];
  return (
    <View style={{ backgroundColor: t.bg, paddingHorizontal: 9, paddingVertical: 3, borderRadius: R.pill, alignSelf: 'flex-start' }}>
      <Text style={{ color: t.fg, fontSize: 12, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

export function Empty({ icon = 'leaf-outline', text, action }: { icon?: IconName; text: string; action?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', padding: SP.xxl, gap: SP.md }}>
      <Ionicons name={icon} size={44} color={C.border} />
      <Txt variant="small" style={{ textAlign: 'center', fontSize: 15 }}>{text}</Txt>
      {action}
    </View>
  );
}

export function Loading() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: SP.xl }}>
      <ActivityIndicator size="large" color={C.primary} />
    </View>
  );
}

export function ErrorView({ message, onRetry, retryLabel }: { message: string; onRetry?: () => void; retryLabel?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: SP.xl, gap: SP.md }}>
      <Ionicons name="cloud-offline-outline" size={44} color={C.muted} />
      <Txt variant="small" style={{ textAlign: 'center' }}>{message}</Txt>
      {onRetry && <Button title={retryLabel ?? 'Retry'} variant="secondary" onPress={onRetry} />}
    </View>
  );
}

export function Header({ title, subtitle, right, onBack }: { title: string; subtitle?: string; right?: ReactNode; onBack?: () => void }) {
  return (
    <View style={styles.header}>
      {onBack && (
        <Pressable onPress={onBack} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={C.text} />
        </Pressable>
      )}
      <View style={{ flex: 1 }}>
        <Txt variant="h2" numberOfLines={1}>{title}</Txt>
        {subtitle ? <Txt variant="small">{subtitle}</Txt> : null}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    borderRadius: R.md,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  card: { backgroundColor: C.card, borderRadius: R.lg, padding: SP.lg, ...shadow },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: R.pill,
    borderWidth: 1,
  },
  input: {
    backgroundColor: C.card,
    borderWidth: 1.5,
    borderColor: C.border,
    borderRadius: R.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: C.text,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SP.md,
    paddingHorizontal: SP.lg,
    paddingTop: SP.sm,
    paddingBottom: SP.md,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.card,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
});
