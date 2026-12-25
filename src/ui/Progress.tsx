import { useState } from 'preact/hooks';
import { CULT_NAMES, belongings, xpRequiredForLevel, type CultKey, type CultMeta, type XpGain } from '../meta/progress';
import { SPEAKERS } from './EventOverlay';
import type { IModifierDefinition } from '../modifiers/ModifierHooks';

const share = (xp: number, level: number) => `${Math.min(100, xp / xpRequiredForLevel(level) * 100)}%`;
/** What a finished run was worth to its patron. */
export function XpSummary({ gain }: { gain: XpGain }) {
  const up = gain.after.level > gain.before.level;
  return <div class="xp-summary" aria-label={`${gain.gained} XP for ${CULT_NAMES[gain.cult]}`}>
    <p><b>+{gain.gained} XP</b> {CULT_NAMES[gain.cult]} · {up ? `Level ${gain.before.level} → ${gain.after.level}` : `Level ${gain.after.level}`}</p>
    <div class="xp-bar"><i style={{ width: share(gain.after.xp, gain.after.level) }} />{!up && <u style={{ width: share(gain.before.xp, gain.before.level) }} />}</div>
    <small>{gain.after.xp} / {xpRequiredForLevel(gain.after.level)} to Level {gain.after.level + 1}</small>
  </div>;
}
export function CultLevel({ cult }: { cult: CultMeta }) {
  return <div class="cult-level"><span>LEVEL {cult.level}</span><div class="xp-bar"><i style={{ width: share(cult.xp, cult.level) }} /></div><span>{cult.xp} / {xpRequiredForLevel(cult.level)} XP</span></div>;
}
const Listing = ({ title, items }: { title: string; items: readonly IModifierDefinition[] }) => items.length ? <div><h3>{title} · {items.length}</h3><ul>{items.map(item => <li key={item.id} title={item.description}><strong>{item.name}</strong> <small>{item.tier}</small></li>)}</ul></div> : null;

/** After a boss: whoever and whatever it opened. */
export function RevealScreen({ opened, gain, onContinue, onCodex }: { opened: CultKey; gain: XpGain | null; onContinue: () => void; onCodex?: () => void }) {
  const speaker = SPEAKERS[opened], { boons, blights } = belongings(opened);
  return <div class="menu-backdrop event-backdrop" data-patron={opened}><section class="menu-panel event-panel reveal-panel" role="dialog" aria-modal="true" aria-labelledby="reveal-title">
    <header class="event-head"><img src={`/assets/openmoji/${speaker.icon}.svg`} alt="" /><div><small>{opened === 'HOMECOMING' ? 'ALL SIX PATRONS CLEARED' : 'NEW PATRON'}</small><h2 id="reveal-title">{CULT_NAMES[opened]} is open</h2></div></header>
    {opened === 'HOMECOMING' && <p class="event-text">Six rounds, one patron added each time, and Azathoth at the end.</p>}
    {boons.length + blights.length > 0 && <p class="event-text">These can now turn up in your runs.</p>}
    <div class="reveal-lists"><Listing title="BOONS" items={boons} /><Listing title="BLIGHTS" items={blights} /></div>
    {gain && <XpSummary gain={gain} />}
    <div class="event-pair">{onCodex && <button type="button" onClick={onCodex}>OPEN IN CODEX</button>}<button type="button" class="event-go" onClick={onContinue}>CONTINUE →</button></div>
  </section></div>;
}
export function UnlockEverything({ done, onUnlock }: { done: boolean; onUnlock: () => void }) {
  const [asking, setAsking] = useState(false);
  if (done) return <button type="button" disabled>EVERYTHING IS UNLOCKED</button>;
  if (!asking) return <button type="button" onClick={() => setAsking(true)}>UNLOCK EVERYTHING</button>;
  return <div class="unlock-ask" ref={panel => panel?.scrollIntoView({ block: 'nearest' })} role="alertdialog" aria-label="Unlock everything"><p>Open every patron, Homecoming, and all their Boons and Blights in this save? It cannot be undone. XP stays as it is.</p><div class="event-pair"><button type="button" onClick={() => setAsking(false)}>CANCEL</button><button type="button" class="event-go" onClick={() => { setAsking(false); onUnlock(); }}>UNLOCK</button></div></div>;
}
