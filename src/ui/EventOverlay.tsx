import { useMemo, useRef, useState } from 'preact/hooks';
import { SeededRng } from '../core/Rng';
import type { Ask, EventDef, EventDesk, EventOption, EventPool, Item } from '../events/EventCatalog';
import { THEMES, pool, speak } from '../rpd/game/words';

/** Who is talking: their face, and their own words from the scrambler. */
export const SPEAKERS: Readonly<Record<EventPool, { readonly name: string; readonly icon: string; readonly words: string }>> = {
  LILITH: { name: 'Lilith', icon: '1F987', words: 'Lilith' }, CTHULHU: { name: 'Cthulhu', icon: '1F991', words: 'Cthulhu' }, TECH: { name: 'The God-Machine', icon: '1F916', words: 'GodMachine' },
  HASTUR: { name: 'Hastur', icon: '1F3AD', words: 'Hastur' }, BROTHERHOOD: { name: 'The Brotherhood', icon: '1F420', words: 'Dagon' }, NYARLATHOTEP: { name: 'Nyarlathotep', icon: '1F408', words: 'Nyarlathotep' },
  HOMECOMING: { name: 'Homecoming', icon: '1F30C', words: 'The Long Table' },
};
/** The scrambled line: the event's own six words, mixed with its patron's. */
export function eventSpeech(event: EventDef, seed: string): string {
  return speak(new SeededRng(`${seed}-${event.id}`), [{ pool: pool(event.bank), weight: 3 }, { pool: THEMES[SPEAKERS[event.pool].words]!, weight: 2 }], 2, 4);
}
interface Step { readonly option: EventOption; readonly ask: Ask; readonly items: Item[]; readonly picked: string[]; readonly rest: readonly EventOption[]; readonly at: number }

export function EventOverlay({ event, desk, seed, fee = 0, onAnswer, onClose }: { event: EventDef; desk: () => EventDesk; seed: string; /** Souls it costs to take anything here. */ fee?: number; onAnswer: (option: EventOption, picked: readonly string[]) => string; onClose: () => void }) {
  const [chosen, setChosen] = useState<readonly number[]>([]), [step, setStep] = useState<Step | null>(null), [marked, setMarked] = useState<readonly string[]>([]), [said, setSaid] = useState<readonly string[] | null>(null);
  const results = useRef<string[]>([]), line = useMemo(() => eventSpeech(event, seed), [event.id, seed]);
  const speaker = SPEAKERS[event.pool], choice = event.kind === 'choice';

  /** Work through the answers one at a time, asking what each one needs just before it happens. */
  const play = (options: readonly EventOption[]): void => {
    const [option, ...rest] = options;
    if (!option) { setStep(null); setSaid([...results.current]); return; }
    // Taking the first answer can use up what the second one needed.
    const off = option.off?.(desk());
    if (off) { results.current.push(`${option.text}: ${off.toLowerCase()}`); play(rest); return; }
    if (option.asks?.length) { setMarked([]); setStep({ option, ask: option.asks[0]!, items: option.asks[0]!.items(desk(), []), picked: [], rest, at: 0 }); return; }
    results.current.push(onAnswer(option, [])); play(rest);
  };
  const pickItem = (id: string) => {
    if (!step) return;
    const need = step.ask.count ?? 1, next = marked.includes(id) ? marked.filter(other => other !== id) : [...marked, id];
    if (next.length < need) { setMarked(next); return; }
    const picked = [...step.picked, ...next], at = step.at + 1, ask = step.option.asks![at];
    setMarked([]);
    if (ask) { setStep({ ...step, ask, items: ask.items(desk(), picked), picked, at }); return; }
    setStep(null); results.current.push(onAnswer(step.option, picked)); play(step.rest);
  };
  const toggle = (index: number) => setChosen(current => current.includes(index) ? current.filter(other => other !== index) : current.length < event.pick ? [...current, index] : [...current.slice(1), index]);
  const kind = event.kind === 'altar' ? 'ALTAR' : choice ? `CHOICE · PICK ${event.pick}` : 'OMEN · LASTS THE RUN';
  const poor = fee > desk().souls, only = event.options[0]!, blocked = choice ? undefined : poor ? `This costs ${fee} Souls to take` : only.off?.(desk());

  return <div class="menu-backdrop event-backdrop" data-patron={event.pool}><section class="menu-panel event-panel" role="dialog" aria-modal="true" aria-labelledby="event-title">
    <header class="event-head"><img src={`/assets/openmoji/${speaker.icon}.svg`} alt="" /><div><small>{speaker.name} · {kind}</small><h2 id="event-title">{event.name}</h2></div><b class="event-souls">{desk().souls} SOULS</b></header>
    <blockquote>{line}</blockquote>
    {fee > 0 && !said && !step && <p class="event-off">The Last Banquet: taking this costs {fee} Souls. Walking away makes a Blight of every 20 Souls you hold, up to 3, for the next round.</p>}
    {said ? <><ul class="event-said">{said.map((text, index) => <li key={index}>{text}</li>)}</ul><button type="button" class="event-go" onClick={onClose}>CONTINUE →</button></>
      : step ? <><p class="event-text">{step.ask.prompt}{(step.ask.count ?? 1) > 1 ? ` ${marked.length} of ${step.ask.count} picked.` : ''}</p><div class="event-options event-items">{step.items.map(item => <button key={item.id} type="button" class={marked.includes(item.id) ? 'selected' : ''} aria-pressed={marked.includes(item.id)} onClick={() => pickItem(item.id)}><strong>{item.label}</strong>{item.text && <small>{item.text}</small>}</button>)}</div></>
        : choice ? <><div class="event-options">{event.options.map((option, index) => { const off = option.off?.(desk()); return <button key={index} type="button" disabled={!!off} class={chosen.includes(index) ? 'selected' : ''} aria-pressed={chosen.includes(index)} onClick={() => toggle(index)}><strong>{option.text}</strong>{off && <small>{off}</small>}</button>; })}</div>
          <button type="button" class="event-go" disabled={chosen.length !== event.pick || poor} onClick={() => play(chosen.map(index => event.options[index]!))}>{chosen.length === event.pick ? 'TAKE BOTH →' : `PICK ${event.pick - chosen.length} MORE`}</button>{fee > 0 && <button type="button" class="event-leave" onClick={onClose}>WALK AWAY</button>}</>
          : <><p class="event-text">{event.text}</p>{blocked && <p class="event-off">{blocked}</p>}<div class="event-pair"><button type="button" class="event-go" disabled={!!blocked} onClick={() => play([only])}>{event.kind === 'omen' ? 'LET IT IN →' : 'ACCEPT →'}</button><button type="button" onClick={onClose}>{event.kind === 'omen' ? 'SEND IT AWAY' : 'WALK AWAY'}</button></div></>}
  </section></div>;
}
