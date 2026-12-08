/** The Regie's colors and sizes. Components use them in their inline styles. */
export const color = {
  bg: "#0f1217",
  panel: "#171b22",
  panel2: "#1e232c",
  panel2Hover: "#262c37",
  line: "#2a303b",
  fg: "#e9ebef",
  muted: "#8b93a1",
  accent: "#3ddc84",
  accentHover: "#5ce79a",
  accentFg: "#06210f",
  pause: "#f5b83d",
  pauseHover: "#f8c862",
  pauseFg: "#2a1d02",
  ending: "#ff5a3c",
  endingHover: "#ff7a61",
  white: "#ffffff",
} as const;

export const radius = {
  panel: "14px",
  control: "10px",
  small: "8px",
} as const;

/** The scoreboard's two looks, picked in the Regie. */
export const boardPalette = {
  dark: {
    bg: "#07090c",
    fg: "#f5f4ef",
    muted: "#8a909a",
    line: "#1d2229",
    ending: "#ff5a3c",
    paused: "#f2a93b",
  },
  light: {
    bg: "#f7f6f1",
    fg: "#0d0f12",
    muted: "#5d636c",
    line: "#d9d7cf",
    ending: "#b3200b",
    paused: "#c2410c",
  },
} as const;
