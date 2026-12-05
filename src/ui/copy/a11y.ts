// Words for the Accessibility menu at the top of the shell. Plain, short, no dashes.
export const a11y = {
  button: "Accessibility",
  buttonLabel: (size: number, mode: string) => `Accessibility ${size}% text${mode ? `, ${mode.toLowerCase()} theme` : ""}`,
  title: "Accessibility",
  textSize: "Text size",
  textHint: "Makes every page's text and spacing bigger. Saved in this browser.",
  sizeName: (n: number) => (n === 100 ? "Standard" : n === 112 ? "Larger" : n === 125 ? "Large" : "Largest"),
  theme: "Theme",
  close: "Close",
  current: "Current",
};
