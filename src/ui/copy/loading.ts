// Words shown while data is still on its way, so a slow load never reads as an empty desk. No dashes.
export const loading = {
  desk: "Loading the desk",
  sources: "Checking your meeting sources",
} as const;
