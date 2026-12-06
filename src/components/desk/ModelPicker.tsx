"use client";

// Settings > AI and rules > AI models. One picker per AI job, like Builder Journal's model settings. Picks live in this browser
// (src/lib/ai/modelPrefs.ts) and travel as a header; the server cleans them and ignores them for guests.
import { useEffect, useState } from "react";
import { Cpu } from "lucide-react";
import { Button, Chip, Panel, fieldClass } from "@/ui/kit";
import { FEATURES, MODEL_DEFAULTS, PICKABLE, type Feature } from "@/lib/ai/models";
import { readPrefs, writePref, type Prefs } from "@/lib/ai/modelPrefs";
import { costOf } from "@/lib/ai/pricing";
import { money } from "@/lib/ai/tokenomics";
import { settingsHub } from "@/ui/copy/settingsHub";
import { HelpTip } from "@/components/shell/HelpTip";

const m = settingsHub.models;
/** Typical tokens for one call of each job, from the sample month in tokenomics. Rounded; for the "about $x a call" hint only. */
const TYPICAL: Record<Feature, { input: number; output: number }> = {
  extract: { input: 7500, output: 2500 }, agent: { input: 15000, output: 1600 }, followup: { input: 3700, output: 1300 },
  document: { input: 2500, output: 600 }, polish: { input: 1500, output: 600 },
};
const perCall = (f: Feature, model: string) => money(costOf({ model, ...TYPICAL[f], cached: 0 }) ?? 0);

export default function ModelPicker({ guest }: { guest: boolean }) {
  const [prefs, setPrefs] = useState<Prefs>({});
  useEffect(() => {
    const sync = () => setPrefs(readPrefs());
    sync();
    window.addEventListener("hrid-ai-models", sync);
    return () => window.removeEventListener("hrid-ai-models", sync);
  }, []);
  return (
    <Panel title={m.title} icon={Cpu} id="ai-models" tip={<HelpTip tip="models" />}>
      <p className="text-sm text-muted">{guest ? m.guest : m.intro}</p>
      <ul className="mt-3 flex flex-col gap-3" data-testid="settings-models">
        {FEATURES.map((f) => {
          const def = MODEL_DEFAULTS[f].model;
          const value = prefs[f] ?? def;
          return (
            <li key={f} className="grid gap-1.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)] sm:items-center">
              <div>
                <span className="font-semibold text-ink">{m.jobs[f].name}</span>
                <span className="block text-sm text-muted">{m.jobs[f].hint}</span>
              </div>
              <div className="grid gap-1">
                <select
                  aria-label={m.jobs[f].name}
                  className={fieldClass}
                  value={value}
                  disabled={guest}
                  onChange={(e) => writePref(f, e.target.value === def ? null : e.target.value)}
                >
                  {PICKABLE.map((id) => <option key={id} value={id}>{m.modelNames[id]}{id === def ? ` (${m.defaultTag})` : ""}</option>)}
                </select>
                <span className="text-xs text-muted">{m.perCall(perCall(f, value))}</span>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button variant="quiet" disabled={guest || Object.keys(prefs).length === 0} onClick={() => FEATURES.forEach((f) => writePref(f, null))}>{m.reset}</Button>
        {guest ? <Chip>{settingsHub.preview.chip}</Chip> : null}
      </div>
      <p className="mt-3 text-xs text-muted">{m.note}</p>
    </Panel>
  );
}
