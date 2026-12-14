import type { ThemeConfig } from 'antd';

export const ABDA = {
  primary: '#354463',
  secondary: '#FAC033',
  tertiary: '#0B8A41',
};

export const abdaTheme: ThemeConfig = {
  token: {
    colorPrimary: ABDA.primary,
    colorInfo: ABDA.primary,
    colorSuccess: ABDA.tertiary,
    colorWarning: ABDA.secondary,
    borderRadius: 8,
    fontFamily:
      '"Segoe UI", "Helvetica Neue", Arial, "Noto Sans", sans-serif',
  },
  components: {
    Layout: {
      siderBg: ABDA.primary,
      headerBg: '#ffffff',
      bodyBg: '#f0f3f8',
    },
    Menu: {
      darkItemBg: ABDA.primary,
      darkSubMenuItemBg: ABDA.primary,
      darkItemSelectedBg: '#2a3750',
    },
  },
};
