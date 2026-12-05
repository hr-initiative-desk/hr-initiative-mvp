// Words for earned autonomy (the quick yes). Plain, short, no dashes.
export const trust = {
  offerTitle: (area: string) => `A quick yes for ${area}?`,
  offerBody: (n: number, area: string) =>
    `You approved the last ${n} ${area} proposals without a change. Want the ones with an owner and a date gathered into one checked list? Sealed items and anything about one person always stay one at a time.`,
  turnOn: "Turn on quick yes",
  notNow: "Not now",
  quickTitle: "Ready for a quick yes",
  quickNote: "These already have an owner and a date, in areas you trust. Uncheck anything you want to look at first.",
  approveChecked: (n: number) => (n === 1 ? "Approve 1 checked" : `Approve ${n} checked`),
  reviewOne: "Review this one on its own",
  reviewEach: (area: string) => `Review ${area} one at a time again`,
  trustedAreas: "Quick yes is on for",
  turnedOn: (area: string) => `Quick yes is on for ${area}. Switch it off here any time.`,
  turnedOff: (area: string) => `${area} is back to one at a time.`,
  partial: (done: number, of: number) => `${done} of ${of} went to the board before it stopped. Try the rest again.`,
  dropped: (area: string) => `Two rejections in ${area}, so it is back to one at a time.`,
} as const;
