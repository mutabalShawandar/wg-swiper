// App is light-mode only by design (see useTheme below) — the `dark` palette is kept so the
// type/shape stays shared, but useColorScheme is deliberately not consulted.

// Contrast notes (WCAG 2.1, light mode): text/background 17.7:1, textMuted/background 7.6:1,
// onPrimary/primary 6.9:1, onLike/like 5.0:1, onPass/pass 10.3:1. Keep new pairs >= 4.5:1.
// `primary` (#F0871F) and `pass` (#374151, already close to WG-Gesucht's own CTA slate #37474F)
// are inspired by wg-gesucht.de's own palette (sampled from its live site, 2026-12-05).
export const palette = {
  light: {
    background: '#FFFFFF',
    surface: '#F4F5F7',
    text: '#111827',
    textMuted: '#4B5563',
    primary: '#F0871F',
    onPrimary: '#111827',
    border: '#D1D5DB',
    like: '#15803D',
    onLike: '#FFFFFF',
    pass: '#374151',
    onPass: '#FFFFFF',
    chip: '#E5E7EB',
    onChip: '#111827',
    placeholder: '#E5E7EB',
    onPlaceholder: '#4B5563',
    overlay: 'rgba(17, 24, 39, 0.72)',
    onOverlay: '#FFFFFF',
  },
  dark: {
    background: '#0B0F14',
    surface: '#161B22',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    primary: '#FDBA74',
    onPrimary: '#111827', // unreachable while the app forces light mode; kept in sync anyway
    border: '#30363D',
    like: '#4ADE80',
    onLike: '#052E16',
    pass: '#D1D5DB',
    onPass: '#111827',
    chip: '#30363D',
    onChip: '#F9FAFB',
    placeholder: '#21262D',
    onPlaceholder: '#9CA3AF',
    overlay: 'rgba(0, 0, 0, 0.72)',
    onOverlay: '#FFFFFF',
  },
} as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const radii = { sm: 6, md: 12, lg: 20, pill: 999 } as const;

// Sizes are base values; <Text> keeps allowFontScaling on so the OS dynamic-type setting
// scales them. Line heights are left unset where scaling would otherwise clip glyphs.
export const typography = {
  display: { fontSize: 28, fontWeight: '700' as const },
  title: { fontSize: 24, fontWeight: '700' as const },
  subtitle: { fontSize: 18, fontWeight: '600' as const },
  body: { fontSize: 16, fontWeight: '400' as const },
  label: { fontSize: 15, fontWeight: '600' as const },
  caption: { fontSize: 13, fontWeight: '400' as const },
};

export type TypographyVariant = keyof typeof typography;

export type Colors = { [K in keyof (typeof palette)['light']]: string };

/** Minimum touch target (iOS HIG 44pt, Material 48dp). */
export const minTouchTarget = 48;

export function useTheme() {
  // Deliberately ignores the OS color scheme: the app is light-mode only for now (product
  // decision), so every screen stays legible/on-brand regardless of the device's dark-mode setting.
  const scheme = 'light' as const;
  return { scheme, colors: palette[scheme] as Colors, spacing, radii, typography };
}
