// The top of Today (Sprig by the greeting with today's stops) and the streak plant on its right edge.
// Counts only, never a card title; nothing here speaks for a sealed card.
import type { Level } from "@/lib/agentic/level";

export const sprigTop = {
  stops: {
    label: "Today with Sprig",
    count: (done: number, total: number) => `${done} of ${total} stops done`,
    lead: {
      suggest: (n: number) => (n === 1 ? "One stop tonight. I will show you where it is, and you press." : `${n} stops tonight. I will show you where each one is, and you press.`),
      fill: (n: number) => (n === 1 ? "One stop tonight. I fill in what the notes say, and you press." : `${n} stops tonight. I fill in what the notes say, and you press.`),
      lineup: (n: number) => (n === 1 ? "One stop tonight. Routine cards can land by themselves after a hold you can stop." : `${n} stops tonight. Routine cards can land by themselves after a hold you can stop.`),
    } satisfies Record<Level, (n: number) => string>,
    clear: "That is everything for tonight. Enjoy your evening.",
    show: "Show me",
    shown: "Sprig is pointing here",
    done: "Done",
    waiting: {
      title: (n: number) => (n === 1 ? "Answer 1 proposal" : `Answer ${n} proposals`),
      why: {
        suggest: "Each one shows the sentence it came from. Read it, then press Approve.",
        fill: "Blank owners and dates are filled from the notes, marked AI filled. Check them, then press Approve.",
        lineup: "Routine ones land after a hold you can stop. The rest wait here for one press.",
      } satisfies Record<Level, string>,
    },
    followups: {
      title: "Look over follow ups",
      why: "Kind nudges for late work. Messages to people always wait for you, at every AI help level.",
    },
    brief: {
      title: "Read the Monday brief",
      why: "Your week on one page, built only from cards that can be shared.",
    },
    gaps: {
      title: (n: number) => (n === 1 ? "Give 1 card an owner or date" : `Give ${n} cards an owner or date`),
      why: "Cards with a blank owner, a blank date, or a date that has passed.",
    },
    sealed: (n: number) => (n === 1 ? "1 sealed item is not on my path. I stay out of it. Open it yourself when you are ready." : `${n} sealed items are not on my path. I stay out of these. Open them yourself when you are ready.`),
    sealedChip: "Waits for you",
  },
  plant: {
    title: (days: number) => (days === 1 ? "1 day streak" : `${days} day streak`),
    dryTitle: "A dry week",
    sample: "Sample streak for the preview. The real one counts days you cleared what was waiting.",
    lines: {
      sprout: "A fresh start. Three good days and the first leaves are out.",
      growing: "Look at it go. Six days of clearing your desk, and it shows.",
      bloom: "Oh wow, what a healthy plant! You have been doing amazing. That flower is for two full weeks.",
      dry: "Looks like our projects need some watering. A couple of follow ups would perk it right up.",
    },
    leafHint: "Hover or tap a leaf.",
    leafTitle: "What the leaves mean",
    leaves: {
      clear: { name: "day cleared", why: "Nothing was left waiting for your yes." },
      early: { name: "yes before due", why: "Cards approved ahead of their dates." },
      follow: { name: "follow up sent", why: "You sent follow ups on late work." },
      quiet: { name: "quiet day", why: "Some work is private. This leaf says nothing more." },
      flower: { name: "two full weeks", why: "A flower opens for every two weeks in a row." },
    },
    leafLabel: (day: number, name: string) => `Day ${day}: ${name}`,
    key: {
      clear: "Dark, full: day cleared",
      early: "Light, slim: yes before due",
      follow: "Tan, round: follow up sent",
      quiet: "White, dashed: quiet day",
    },
    tag: { day: (d: number) => `Day ${d}`, dry: "Dry week", skip: "Skip ahead" },
    tagLabel: (now: string) => `Skip ahead in time. Now showing ${now}.`,
    potLabel: (n: number) => `Change the pot. Pot ${n} of 4.`,
    potHint: "Tap the pot to change it. The tag skips ahead for the demo.",
    alt: (what: string) => `Your streak plant, ${what}`,
  },
} as const;
