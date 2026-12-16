import type { ThemeConfig } from 'antd';

/**
 * Identidade visual alinhada a https://institutoabda.com.br
 * (assets/css/style.css + Google Fonts do site).
 */
export const ABDA = {
  primary: '#354463',
  primaryDeep: '#2a3750',
  secondary: '#FAC033',
  secondarySoft: '#F2C63F',
  tertiary: '#0B8A41',
  surface: '#f8fafc',
  ink: '#292943',
  muted: '#727C92',
  link: '#727C92',
};

export const ABDA_FONTS = {
  body: '"Quicksand", sans-serif',
  display: '"Quicksand", sans-serif',
  accent: '"Caveat", cursive',
  serif: '"Merriweather", Georgia, serif',
};

export const abdaTheme: ThemeConfig = {
  token: {
    colorPrimary: ABDA.primary,
    colorInfo: ABDA.primary,
    colorSuccess: ABDA.tertiary,
    colorWarning: ABDA.secondary,
    colorLink: ABDA.primary,
    colorText: ABDA.ink,
    colorTextSecondary: ABDA.muted,
    colorBgLayout: ABDA.surface,
    colorBgContainer: '#ffffff',
    borderRadius: 10,
    borderRadiusLG: 14,
    fontFamily: ABDA_FONTS.body,
    fontSize: 15,
    controlHeight: 40,
    motionDurationMid: '0.22s',
  },
  components: {
    Layout: {
      siderBg: ABDA.primaryDeep,
      headerBg: 'rgba(255,255,255,0.86)',
      bodyBg: 'transparent',
      headerHeight: 64,
    },
    Menu: {
      darkItemBg: 'transparent',
      darkSubMenuItemBg: 'transparent',
      darkItemSelectedBg: 'rgba(250, 192, 51, 0.18)',
      darkItemHoverBg: 'rgba(255,255,255,0.08)',
      darkItemSelectedColor: ABDA.secondary,
      itemBorderRadius: 8,
      iconSize: 16,
    },
    Button: {
      primaryShadow: 'none',
      defaultShadow: 'none',
      fontWeight: 600,
    },
    Table: {
      headerBg: '#f3f5f7',
      headerColor: ABDA.primary,
      rowHoverBg: '#f8fafc',
    },
    Tabs: {
      inkBarColor: ABDA.secondary,
      itemSelectedColor: ABDA.primary,
      itemHoverColor: ABDA.primary,
    },
    Card: {
      paddingLG: 20,
    },
  },
};
