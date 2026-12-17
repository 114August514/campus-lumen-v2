import { createTheme } from "@mui/material/styles";

export const theme = createTheme({
  cssVariables: true,
  palette: {
    mode: "light",
    primary: {
      main: "#426A8D",
      light: "#EAF0F6",
      dark: "#2F506D",
      contrastText: "#FFFFFF",
    },
    secondary: {
      main: "#637B88",
      light: "#EEF2F4",
      dark: "#435A67",
    },
    background: {
      default: "#F6F8FB",
      paper: "#FFFFFF",
    },
    text: {
      primary: "#202B38",
      secondary: "#667382",
    },
    divider: "#E4E9EF",
    success: { main: "#47766B" },
    warning: { main: "#9A7548" },
    error: { main: "#B75A61" },
  },
  shape: { borderRadius: 16 },
  typography: {
    fontFamily: 'Inter, Arial, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif',
    h1: { fontSize: "2.25rem", fontWeight: 650, letterSpacing: "-0.04em", lineHeight: 1.2 },
    h2: { fontSize: "1.75rem", fontWeight: 650, letterSpacing: "-0.03em", lineHeight: 1.25 },
    h3: { fontSize: "1.35rem", fontWeight: 650, letterSpacing: "-0.02em" },
    h4: { fontSize: "1.15rem", fontWeight: 650 },
    subtitle1: { fontSize: "0.95rem", fontWeight: 600 },
    body1: { fontSize: "0.94rem", lineHeight: 1.7 },
    body2: { fontSize: "0.84rem", lineHeight: 1.65 },
    button: { fontSize: "0.875rem", fontWeight: 600, textTransform: "none" },
    caption: { fontSize: "0.75rem", lineHeight: 1.5 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { minWidth: 320, backgroundColor: "#F6F8FB" },
        "::selection": { background: "#DCE7F0" },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 12, minHeight: 40, paddingInline: 14 },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: { borderRadius: 12 },
      },
    },
    MuiPaper: {
      styleOverrides: {
        rounded: { borderRadius: 18 },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: 9, fontWeight: 550 },
      },
    },
  },
});
