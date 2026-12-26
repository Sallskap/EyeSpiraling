import { useState } from 'preact/hooks';
import { DAILY_BOONS, dailyLabel, type DailyRun } from '../meta/daily';
import { MODIFIER_REGISTRY } from '../modifiers/ModifierCatalog';
import { cultName, belongings, isMinas, minaOpen, MINA_CULTS, MINA_LEVEL, MAX_LEVEL, NYARL_SHARE, NYARL_SHARE_LEVEL, xpRequiredForLevel, type CultKey, type CultMeta, type DailyMeta, type MetaSave, type PatronKey, type XpGain } from '../meta/progress';
import { SPEAKERS } from './EventOverlay';
import type { IModifierDefinition } from '../modifiers/ModifierHooks';

const share = (xp: number, level: number) => level >= MAX_LEVEL ? '100%' : `${Math.min(100, xp / xpRequiredForLevel(level) * 100)}%`;
/** What a finished run was worth to its patron. */
export function XpSummary({ gain, meta }: { gain: XpGain; meta: MetaSave }) {
  const up = gain.after.level > gain.before.level;
  return <div class="xp-summary" aria-label={`${gain.gained} XP for ${cultName(meta, gain.cult)}`}>
    <p><b>+{gain.gained} XP</b> {cultName(meta, gain.cult)} · {up ? `Level ${gain.before.level} → ${gain.after.level}` : `Level ${gain.after.level}`}</p>
    <div class="xp-bar"><i style={{ width: share(gain.after.xp, gain.after.level) }} />{!up && <u style={{ width: share(gain.before.xp, gain.before.level) }} />}</div>
    <small>{gain.waiting ? `${gain.after.xp} XP kept. Beat ${cultName(meta, gain.cult)} to start leveling up` : gain.after.level >= MAX_LEVEL ? 'Highest level reached' : `${gain.after.xp} / ${xpRequiredForLevel(gain.after.level)} to Level ${gain.after.level + 1}`}</small>
    {gain.mina && <small><b>Mina’s Favorite Game is open!</b> It can now turn up in your runs.</small>}
    {gain.shared?.length ? <div class="xp-shared"><b>Nyarlathotep shares +{gain.shared[0]!.gained} XP with each:</b><ul>{gain.shared.map(one => <li key={one.cult}>{cultName(meta, one.cult)} · {one.after.level > one.before.level ? `Level ${one.before.level} → ${one.after.level}` : `Level ${one.after.level}`}</li>)}</ul></div> : null}
  </div>;
}
/** How to open Mina's Favorite Game, and how far along each of the two is. */
export const minaHint = (meta: MetaSave): string => `Mina’s Favorite Game opens at level ${MINA_LEVEL} with both ${MINA_CULTS.map(key => `${cultName(meta, key)} (now ${meta.cults[key].level})`).join(' and ')}.`;
export function CultLevel({ cult, id, meta }: { cult: CultMeta; id: CultKey; meta: MetaSave }) {
  return <div class="cult-level"><span>LEVEL {cult.level}</span><div class="xp-bar"><i style={{ width: share(cult.xp, cult.level) }} /></div><span>{!cult.goodEndingCleared ? `🔒 ${cult.xp} XP KEPT` : cult.level >= MAX_LEVEL ? 'MAX' : `${cult.xp} / ${xpRequiredForLevel(cult.level)} XP`}</span>
    {!cult.goodEndingCleared && <small>Beat {cultName(meta, id)} to start leveling up. The XP you earn before that is kept.</small>}
    {MINA_CULTS.includes(id as PatronKey) && !minaOpen(meta) && <small>{minaHint(meta)}</small>}
    {id === 'NYARLATHOTEP' && <small>{cult.level >= NYARL_SHARE_LEVEL ? 'On' : `At level ${NYARL_SHARE_LEVEL}`}: {NYARL_SHARE * 100}% of the XP from any run also goes to every other open patron.</small>}</div>;
}
const Listing = ({ title, items }: { title: string; items: readonly IModifierDefinition[] }) => items.length ? <div><h3>{title} · {items.length}</h3><ul>{items.map(item => <li key={item.id} title={item.description}><strong>{item.name}</strong> <small>{item.tier}</small></li>)}</ul></div> : null;

/** After a boss: whoever and whatever it opened. */
export function RevealScreen({ opened, meta, gain, onContinue, onCodex }: { opened: CultKey; meta: MetaSave; gain: XpGain | null; onContinue: () => void; onCodex?: () => void }) {
  const speaker = SPEAKERS[opened], all = belongings(opened), boons = all.boons.filter(item => !isMinas(item.id)), blights = all.blights.filter(item => !isMinas(item.id));
  return <div class="menu-backdrop event-backdrop" data-patron={opened}><section class="menu-panel event-panel reveal-panel" role="dialog" aria-modal="true" aria-labelledby="reveal-title">
    <header class="event-head"><img src={`/assets/openmoji/${speaker.icon}.svg`} alt="" /><div><small>{opened === 'HOMECOMING' ? 'ALL SIX PATRONS CLEARED' : 'NEW PATRON'}</small><h2 id="reveal-title">{cultName(meta, opened)} is open</h2></div></header>
    {opened === 'HOMECOMING' && <p class="event-text">Six rounds, one patron added each time, and Azathoth at the end.</p>}
    {boons.length + blights.length > 0 && <p class="event-text">These can now turn up in your runs.</p>}
    <div class="reveal-lists"><Listing title="BOONS" items={boons} /><Listing title="BLIGHTS" items={blights} /></div>
    {gain && <XpSummary gain={gain} meta={meta} />}
    <div class="event-pair">{onCodex && <button type="button" onClick={onCodex}>OPEN IN CODEX</button>}<button type="button" class="event-go" onClick={onContinue}>CONTINUE →</button></div>
  </section></div>;
}
export function UnlockEverything({ done, onUnlock }: { done: boolean; onUnlock: () => void }) {
  const [asking, setAsking] = useState(false);
  if (done) return <button type="button" disabled>EVERYTHING IS UNLOCKED</button>;
  if (!asking) return <button type="button" onClick={() => setAsking(true)}>UNLOCK EVERYTHING</button>;
  return <div class="unlock-ask" ref={panel => panel?.scrollIntoView({ block: 'nearest' })} role="alertdialog" aria-label="Unlock everything"><p>Open every patron, Homecoming, and all their Boons and Blights in this save? It cannot be undone. XP stays as it is.</p><div class="event-pair"><button type="button" onClick={() => setAsking(false)}>CANCEL</button><button type="button" class="event-go" onClick={() => { setAsking(false); onUnlock(); }}>UNLOCK</button></div></div>;
}

const find = (id: string) => MODIFIER_REGISTRY.getBoon(id) ?? MODIFIER_REGISTRY.getHazard(id);
const nameList = (ids: readonly string[]) => ids.map(id => find(id)?.name ?? id).join(', ');
const roundName = (index: number) => index === DAILY_BOONS.length - 1 ? 'Boss' : `Round ${index + 1}`;
/** Today's run, all of it, before you start. */
export function DailyPanel({ daily, meta, record, onStart, onClose }: { daily: DailyRun; meta: MetaSave; record: DailyMeta; onStart: (daily: DailyRun) => void; onClose: () => void }) {
  const speaker = SPEAKERS[daily.cult];
  return <div class="menu-backdrop event-backdrop" data-patron={daily.cult}><section class="menu-panel event-panel daily-panel" role="dialog" aria-modal="true" aria-labelledby="daily-title">
    <header class="event-head"><img src={`/assets/openmoji/${speaker.icon}.svg`} alt="" /><div><small>DAILY RUN · {dailyLabel(daily.dateKey).toUpperCase()}</small><h2 id="daily-title">{cultName(meta, daily.cult)}</h2></div></header>
    <p class="event-text">Five rounds and the boss, with no shops and no events. Everyone gets the same Boons and Blights today, and they add up.</p>
    <table><thead><tr><th>Before</th><th>Boons</th><th>Blights</th></tr></thead><tbody>{daily.rounds.map((round, index) => <tr key={index}><th>{roundName(index)}</th><td>{nameList(round.boons)}</td><td>{nameList(round.blights)}</td></tr>)}</tbody></table>
    <p class="daily-record">{!record.attempts ? 'Not played yet today.' : record.cleared ? `Cleared today, in ${record.attempts} ${record.attempts === 1 ? 'try' : 'tries'}.` : `${record.attempts} ${record.attempts === 1 ? 'try' : 'tries'} today. ${record.bestRound ? `Best: ${record.bestRound} of 5 rounds.` : 'No round cleared yet.'}`}</p>
    <div class="event-pair"><button type="button" onClick={onClose}>BACK</button><button type="button" class="event-go" onClick={() => onStart(daily)}>START →</button></div>
  </section></div>;
}
/** What this round adds, where the shop would be. */
export function DailyBrief({ daily, round, onPreview, onPin, onBegin }: { daily: DailyRun; round: number; onPreview: (item: IModifierDefinition | null) => void; /** Keep it on the scanner. */ onPin: () => void; onBegin: () => void }) {
  const now = daily.rounds[round - 1] ?? { boons: [], blights: [] };
  const row = (title: string, ids: readonly string[]) => <><span>{title}</span>{ids.map((id, index) => { const item = find(id); return item && <button type="button" key={`${id}-${index}`} class="daily-item" onMouseEnter={() => onPreview(item)} onMouseLeave={() => onPreview(null)} onFocus={() => onPreview(item)} onBlur={() => onPreview(null)} onClick={onPin}><strong>{item.name}</strong><small>{item.tier}. {item.description}</small></button>; })}</>;
  return <div class="daily-brief" aria-label="Today's Boons and Blights">{row('NEW BOONS', now.boons)}{row('NEW BLIGHTS', now.blights)}<button class="continue-campaign" type="button" onClick={onBegin}>{round >= DAILY_BOONS.length ? 'FACE THE BOSS' : `BEGIN ROUND ${round}`} <span>→</span></button></div>;
}
