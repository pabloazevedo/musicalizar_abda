import type { ThemeConfig } from 'antd';

export const ABDA = {
  primary: '#354463',
  primaryDeep: '#24314a',
  secondary: '#FAC033',
  tertiary: '#0B8A41',
  surface: '#f3f5f9',
  ink: '#1c2433',
  muted: '#5c6b82',
};

export const abdaTheme: ThemeConfig = {
  token: {
    colorPrimary: ABDA.primary,
    colorInfo: ABDA.primary,
    colorSuccess: ABDA.tertiary,
    colorWarning: ABDA.secondary,
    colorText: ABDA.ink,
    colorTextSecondary: ABDA.muted,
    colorBgLayout: ABDA.surface,
    colorBgContainer: '#ffffff',
    borderRadius: 10,
    borderRadiusLG: 14,
    fontFamily: '"Source Sans 3", "Segoe UI", sans-serif',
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
      headerBg: '#eef1f6',
      headerColor: ABDA.primary,
      rowHoverBg: '#f7f8fb',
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
