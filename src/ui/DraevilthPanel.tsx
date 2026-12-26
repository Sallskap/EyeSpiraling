import { SINS } from '../events/SinCatalog';
import { CULT_TITLES, XP_PER_SIN, chosenSins, draevilLimit, type CultKey, type CultMeta, type Draevil } from '../meta/progress';
import { SPEAKERS } from './EventOverlay';

/** Pick a level: it plays with every sin up to it. Once all seven are beaten, each one is a switch. */
export function DraevilthPanel({ cult, meta, onChange, onClose }: { cult: CultKey; meta: CultMeta; onChange: (next: Draevil) => void; onClose: () => void }) {
  const { draevil } = meta, limit = draevilLimit(meta), on = new Set(chosenSins(meta)), free = draevil.maxCleared >= 7, speaker = SPEAKERS[cult];
  const press = (sin: number) => {
    if (!free) { onChange({ ...draevil, selected: draevil.selected === sin ? sin - 1 : sin }); return; }
    const next = new Set(on); if (!next.delete(sin)) next.add(sin);
    onChange({ ...draevil, selected: next.size ? 7 : 0, off: [1, 2, 3, 4, 5, 6, 7].filter(other => !next.has(other)) });
  };
  return <div class="menu-backdrop event-backdrop sins-backdrop" data-patron={cult}><section class="menu-panel event-panel sins-panel" role="dialog" aria-modal="true" aria-labelledby="sins-title">
    <header class="event-head"><img src={`/assets/openmoji/${speaker.icon}.svg`} alt="" /><div><small>DRAEVILTH · {((meta.goodEndingCleared && CULT_TITLES[cult].after) || CULT_TITLES[cult].name).toUpperCase()}</small><h2 id="sins-title">{on.size ? free ? `${on.size} of 7 sins` : `Level ${on.size}` : 'No sins'}</h2></div><b class="event-souls">+{Math.round(on.size * XP_PER_SIN * 100)}% XP</b></header>
    <p class="event-text">{free ? 'All seven are beaten. Switch any of them on or off.' : 'Each level adds a sin to the ones before it. Win at a level to open the next.'}</p>
    <div class="event-options sins-list">{SINS[cult].map((def, index) => { const sin = index + 1, locked = sin > limit; return <button key={def.key} type="button" disabled={locked} class={on.has(sin) ? 'selected' : ''} aria-pressed={on.has(sin)} onClick={() => press(sin)}><strong>{sin}. {def.sin} · {def.name}{draevil.maxCleared >= sin ? ' ✓' : ''}</strong><small>{locked ? `Win at level ${sin - 1} to open this` : def.text}</small></button>; })}</div>
    <div class="event-pair"><button type="button" disabled={!on.size} onClick={() => onChange({ ...draevil, selected: 0 })}>NO SINS</button><button type="button" class="event-go" onClick={onClose}>DONE</button></div>
  </section></div>;
}
