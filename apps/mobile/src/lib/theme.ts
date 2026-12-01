export const palette = {
  dark: { bg: '#0E1013', surface: '#171A1F', surface2: '#20242B', border: '#2B3038', text: '#FFFFFF', muted: '#A3ACB9', accent: '#2F8CFF', accentText: '#FFFFFF', success: '#2ECC8F', warn: '#F5B83D', danger: '#FF5C5C' },
  light: { bg: '#F4F6F9', surface: '#FFFFFF', surface2: '#EBEEF3', border: '#D7DCE3', text: '#0E1013', muted: '#5A6372', accent: '#0A6CEB', accentText: '#FFFFFF', success: '#138A5E', warn: '#9A6700', danger: '#C62828' },
};
export type Colors = typeof palette.dark;
export const radius = { sm: 8, md: 14, lg: 20 };
export const space = (n: number) => n * 4;
