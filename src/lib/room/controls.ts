// Room controls. Muting is a promise that nothing you say is captured, so it pauses dictation too, not only the live audio.
export type Controls = { want: boolean; muted: boolean };
export type DictationState = "on" | "paused" | "off";

export const shouldListen = (c: Controls) => c.want && !c.muted;
export const dictationState = (c: Controls): DictationState => (!c.want ? "off" : c.muted ? "paused" : "on");
