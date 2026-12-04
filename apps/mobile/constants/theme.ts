import { Platform } from "react-native";

/**
 * Last Words — Archival Stationery Design System
 *
 * Light Primary: Warm Ivory & Linen cotton paper (#FBF8F1 / #F3EDE0),
 * Deep Charcoal ink (#1F2421), Botanical Forest accent (#274E3B),
 * and Antique Brass Gold wax seal accent (#946628).
 *
 * Dark Secondary: Warm Espresso Charcoal Study (#171614 / #211F1C),
 * Cream Parchment ink (#F2ECE1), Soft Botanical Sage (#6BA888),
 * and Warm Burnished Gold (#C79B56).
 */
export const Colors = {
  light: {
    // Grounds & Paper Surfaces
    background: "#FBF8F1",
    surface: "#FFFDF8",
    surfaceRaised: "#F3EDE0",
    surfaceTinted: "#EAE1D0",
    inputBackground: "#FFFDF8",

    // Borders & Hairlines
    border: "#DDD4C2",
    borderSubtle: "#EBE3D3",

    // Ink Typography (Tinted charcoal/olive — never neutral gray)
    text: "#1F2421",
    textMuted: "#50564D",
    textSubtle: "#5D6256",

    // Primary Botanical Forest Accent
    primary: "#274E3B",
    primaryLight: "#34674E",
    primarySurface: "#EAF1EC",
    primaryBorder: "#BFD4C6",
    onPrimary: "#FBF8F1",

    headerBackground: "#FBF8F1",
    headerText: "#1F2421",
    borderHighlight: "#C9BFA9",

    // Secondary Brass Gold / Wax Seal Accent
    gold: "#946628",
    goldSurface: "#F7EFE1",
    goldBorder: "#DFCBA6",
    onGold: "#FFFDF8",

    // Status & Pulse Semantics
    pulse: "#274E3B",
    pulseSurface: "#E5EFE8",
    pulseBorder: "#B9D1C1",

    success: "#274E3B",
    successSurface: "#E5EFE8",
    successBorder: "#B9D1C1",

    warning: "#9B5A18",
    warningSurface: "#FAF0DF",
    warningBorder: "#E5C9A0",

    danger: "#98352E",
    dangerSurface: "#FAEAE8",
    dangerBorder: "#E2BCB8",
    onDanger: "#FFFDF8",

    // Legacy aliases preserved for internal compatibility during transition
    pulseEmerald: "#274E3B",
    pulseEmeraldSurface: "#E5EFE8",
    cardBorder: "#DDD4C2",
    tint: "#274E3B",
    icon: "#50564D",
    tabIconDefault: "#5D6256",
    tabIconSelected: "#274E3B",
  },
  dark: {
    // Grounds & Study Surfaces (Warm Espresso Charcoal — zero blue-black)
    background: "#171614",
    surface: "#211F1C",
    surfaceRaised: "#2B2823",
    surfaceTinted: "#35312B",
    inputBackground: "#1C1A17",

    // Borders & Hairlines
    border: "#3D3830",
    borderSubtle: "#2E2A24",

    // Ink Typography (Warm Parchment)
    text: "#F2ECE1",
    textMuted: "#C2BBAA",
    textSubtle: "#9F9888",

    // Primary Botanical Sage Accent
    primary: "#6BA888",
    primaryLight: "#82BA9D",
    primarySurface: "#1E2D24",
    primaryBorder: "#344E3F",
    onPrimary: "#111C16",

    headerBackground: "#171614",
    headerText: "#F2ECE1",
    borderHighlight: "#4D473D",

    // Secondary Burnished Gold / Wax Seal Accent
    gold: "#D2A765",
    goldSurface: "#2D2519",
    goldBorder: "#56442A",
    onGold: "#1C150B",

    // Status & Pulse Semantics
    pulse: "#6BA888",
    pulseSurface: "#1E2D24",
    pulseBorder: "#344E3F",

    success: "#6BA888",
    successSurface: "#1E2D24",
    successBorder: "#344E3F",

    warning: "#DDA253",
    warningSurface: "#2F2416",
    warningBorder: "#594326",

    danger: "#D9756C",
    dangerSurface: "#331D1B",
    dangerBorder: "#5E3430",
    onDanger: "#1E0F0E",

    // Legacy aliases
    pulseEmerald: "#6BA888",
    pulseEmeraldSurface: "#1E2D24",
    cardBorder: "#3D3830",
    tint: "#6BA888",
    icon: "#C2BBAA",
    tabIconDefault: "#9F9888",
    tabIconSelected: "#6BA888",
  },
} as const;

export type ThemeColors = {
  background: string;
  surface: string;
  surfaceRaised: string;
  surfaceTinted: string;
  inputBackground: string;
  border: string;
  borderSubtle: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  primary: string;
  primaryLight: string;
  primarySurface: string;
  primaryBorder: string;
  onPrimary: string;
  gold: string;
  goldSurface: string;
  goldBorder: string;
  onGold: string;
  pulse: string;
  pulseSurface: string;
  pulseBorder: string;
  success: string;
  successSurface: string;
  successBorder: string;
  warning: string;
  warningSurface: string;
  warningBorder: string;
  danger: string;
  dangerSurface: string;
  dangerBorder: string;
  onDanger: string;
  headerBackground: string;
  headerText: string;
  borderHighlight: string;
  pulseEmerald: string;
  pulseEmeraldSurface: string;
  cardBorder: string;
  tint: string;
  icon: string;
  tabIconDefault: string;
  tabIconSelected: string;
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 14,
  lg: 20,
  xl: 28,
  xxl: 40,
} as const;

export const Radius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

export const Fonts = Platform.select({
  ios: {
    sans: "System",
    serif: "Georgia",
    rounded: "ui-rounded",
    mono: "Menlo",
  },
  android: {
    sans: "sans-serif",
    serif: "serif",
    rounded: "sans-serif",
    mono: "monospace",
  },
  default: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "'Newsreader', 'Cormorant Garamond', Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', system-ui, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  },
});

export const Shadows = {
  paperLight: Platform.select({
    web: {
      boxShadow: "0 1px 2px rgba(31, 36, 33, 0.04), 0 8px 24px rgba(105, 89, 63, 0.06)",
    },
    default: {
      shadowColor: "#4A3F2E",
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.07,
      shadowRadius: 10,
      elevation: 2,
    },
  }),
  paperDark: Platform.select({
    web: {
      boxShadow: "0 2px 12px rgba(0, 0, 0, 0.35)",
    },
    default: {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 10,
      elevation: 3,
    },
  }),
};
