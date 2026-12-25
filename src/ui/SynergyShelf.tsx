import { useState } from 'preact/hooks';
import { showCard } from './EmojiIndex';
import type { MetaSave } from '../meta/progress';
import { SYNERGY_TEXT } from '../meta/synergyText';
import { MODIFIER_REGISTRY } from '../modifiers/ModifierCatalog';
import { SYNERGY_CATALOG } from '../modifiers/SynergyCatalog';

const nameOf = (id: string) => (MODIFIER_REGISTRY.getBoon(id) ?? MODIFIER_REGISTRY.getHazard(id))?.name ?? id;
/** Synergies open when you first hold every part at once. Until then, only the parts you have ever held are named. */
export function SynergyShelf({ meta, start, onPractice }: { meta: MetaSave; start?: string; onPractice: (id: string) => void }) {
  const [picked, setPicked] = useState<string | null>(start ?? null), found = new Set(meta.codex.seenSynergies), done = new Set(meta.codex.completedTutorials), held = new Set([...meta.codex.seenBoons, ...meta.codex.seenBlights]);
  const item = SYNERGY_CATALOG.find(one => one.id === picked), open = !!item && found.has(item.id);
  const column = (title: string, kind: 'BOON' | 'BLIGHT') => { const list = SYNERGY_CATALOG.filter(one => one.kind === kind); return <div><h3>{title} · {list.filter(one => found.has(one.id)).length} OF {list.length}</h3>{list.map(one => { const known = one.members.filter(id => held.has(id)).length; return <button key={one.id} type="button" class={`${picked === one.id ? 'selected' : ''}${found.has(one.id) ? '' : ' unknown'}`} aria-pressed={picked === one.id} onClick={() => { setPicked(one.id); showCard(); }}>{found.has(one.id) ? <>{one.name}{done.has(one.id) && <i aria-label="practiced"> ✓</i>}</> : '🔒 ???'}<small>{found.has(one.id) ? `${one.members.length} parts` : `${known} of ${one.members.length} parts seen`}</small></button>; })}</div>; };
  return <div class="codex-body"><div class="codex-lists">{column('HELPFUL', 'BOON')}{column('HARMFUL', 'BLIGHT')}</div>
    <article>{item ? <><small>{item.kind === 'BOON' ? 'HELPFUL' : 'HARMFUL'} SYNERGY</small><h3>{open ? item.name : '???'}</h3><p>{open ? SYNERGY_TEXT[item.id] : 'Hold every part at the same time to discover it.'}</p>
      <ul class="synergy-parts">{item.members.map(id => { const boon = !!MODIFIER_REGISTRY.getBoon(id); return <li key={id} class={open || held.has(id) ? boon ? 'boon' : 'blight' : 'unknown'}>{open || held.has(id) ? nameOf(id) : '???'}<small>{boon ? 'Boon' : 'Blight'}</small></li>; })}</ul>
      {open && <><p class="synergy-note">More copies of its parts make it stronger.</p><button type="button" class="event-go" onClick={() => onPractice(item.id)}>{done.has(item.id) ? 'PRACTICE AGAIN →' : 'PLAY TUTORIAL →'}</button></>}</> : <p class="codex-empty">Some Boons and Blights do more together. Hold every part of a synergy to discover it here.</p>}</article></div>;
}
