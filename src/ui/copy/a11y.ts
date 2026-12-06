// Words for the Accessibility menu at the top of the shell. Plain, short, no dashes.
export const a11y = {
  button: "Accessibility",
  buttonLabel: (size: number, mode: string, tone = "") => `Accessibility ${size}% text${mode ? `, ${mode.toLowerCase()} theme` : ""}${tone ? `, ${tone.toLowerCase()} colors` : ""}`,
  title: "Accessibility",
  textSize: "Text size",
  textHint: "Makes every page's text and spacing bigger. Saved in this browser.",
  sizeName: (n: number) => (n === 100 ? "Standard" : n === 112 ? "Larger" : n === 125 ? "Large" : "Largest"),
  theme: "Theme",
  colors: "Colors",
  colorsHint: "Warm trims blue light. High contrast gives the strongest text and lines. Works with light or dark.",
  tone: { standard: "Standard", warm: "Warm", contrast: "High contrast" } as Record<string, string>,
  toneNote: { standard: "Default colors", warm: "Less blue light", contrast: "Strongest edges" } as Record<string, string>,
  close: "Close",
  current: "Current",
};
