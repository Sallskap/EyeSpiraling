import { useState } from 'preact/hooks';
import { BLIGHT_CATALOG, BOON_CATALOG } from '../modifiers/ModifierCatalog';
import type { EmojiEntity } from '../data/emoji_taxonomy';
import { EmojiIndex, showCard } from './EmojiIndex';
import { MechanicShelf } from './MechanicShelf';
import { MECHANICS } from '../practice/mechanics';
import { SynergyShelf } from './SynergyShelf';
import { SYNERGY_CATALOG } from '../modifiers/SynergyCatalog';
import type { IModifierDefinition } from '../modifiers/ModifierHooks';
import { minaHint } from './Progress';
import { cultChanged, cultName, PATRONS, homeOf, isMinas, isOpen, minaOpen, type MetaSave, type PatronKey } from '../meta/progress';

type Shelf = PatronKey | 'SHARED';
/** Every Boon and Blight, by patron. What is still locked says who to clear for it. */
export function Codex({ meta, start, synergy, catalog, onPractice, onClose }: { meta: MetaSave; catalog: readonly EmojiEntity[]; start?: Shelf; /** Open on this synergy. */ synergy?: string; onPractice: (id: string) => void; onClose: () => void }) {
  const [shelf, setShelf] = useState<Shelf>(start ?? 'SHARED'), [picked, setPicked] = useState<string | null>(null), [part, setPart] = useState<'MECHANICS' | 'ITEMS' | 'SYNERGIES' | 'EMOJIS'>(synergy ? 'SYNERGIES' : 'ITEMS');
  const open = shelf === 'SHARED' || meta.cults[shelf].unlocked, before = shelf === 'SHARED' ? null : PATRONS.find(key => meta.cults[key].unlocked && !meta.cults[key].goodEndingCleared) ?? PATRONS[PATRONS.indexOf(shelf) - 1];
  const mine = (list: readonly IModifierDefinition[]) => list.filter(item => homeOf(item.id) === (shelf === 'SHARED' ? null : shelf)), item = open ? [...BOON_CATALOG, ...BLIGHT_CATALOG].find(one => one.id === picked) : undefined, practiced = new Set(meta.codex.completedTutorials);
  const all = BOON_CATALOG.length + BLIGHT_CATALOG.length;
  const readable = (id: string) => open && (!isMinas(id) || isOpen(meta, id));
  const column = (title: string, list: readonly IModifierDefinition[]) => <div><h3>{title} · {list.length}</h3>{list.map(one => <button key={one.id} type="button" class={picked === one.id ? 'selected' : ''} disabled={!readable(one.id)} aria-pressed={picked === one.id} onClick={() => { setPicked(one.id); showCard(); }}>{readable(one.id) ? <>{one.name}{practiced.has(one.id) && <i aria-label="practiced"> ✓</i>}</> : '🔒 Locked'}<small>{one.tier}</small></button>)}</div>;
  return <div class="menu-backdrop codex-backdrop" data-patron={shelf}><section class="menu-panel codex" role="dialog" aria-modal="true" aria-labelledby="codex-title">
    <header><h2 id="codex-title">MASTERY CODEX</h2><span>{part === 'MECHANICS' ? `${MECHANICS.filter(one => practiced.has(one.id)).length} of ${MECHANICS.length} practiced` : part === 'SYNERGIES' ? `${meta.codex.seenSynergies.length} of ${SYNERGY_CATALOG.length} discovered` : part === 'EMOJIS' ? `${catalog.length.toLocaleString('en-US')} emojis` : `${[...BOON_CATALOG, ...BLIGHT_CATALOG].filter(one => practiced.has(one.id)).length} of ${all} practiced`}</span><button type="button" onClick={onClose} aria-label="Close Codex">×</button></header>
    <div class="codex-tabs" role="tablist">{([['MECHANICS', 'MECHANICS'], ['ITEMS', 'BOONS & BLIGHTS'], ['SYNERGIES', 'SYNERGIES'], ['EMOJIS', 'EMOJI INDEX']] as const).map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={part === key} class={part === key ? 'selected' : ''} onClick={() => setPart(key)}>{label}</button>)}</div>
    {part === 'EMOJIS' ? <EmojiIndex catalog={catalog} /> : part === 'MECHANICS' ? <MechanicShelf meta={meta} onPractice={onPractice} /> : part === 'SYNERGIES' ? <SynergyShelf meta={meta} onPractice={onPractice} start={synergy} /> : <>
    <nav>{(['SHARED', ...PATRONS] as Shelf[]).map(key => <button key={key} type="button" data-patron={key} data-changed={PATRONS.includes(key as PatronKey) && cultChanged(meta, key as PatronKey) || undefined} class={`${PATRONS.includes(key as PatronKey) ? 'cult-button ' : ''}${shelf === key ? 'selected' : ''}`} aria-pressed={shelf === key} onClick={() => { setShelf(key); setPicked(null); }}>{key !== 'SHARED' && !meta.cults[key].unlocked ? '🔒 ' : ''}{key === 'SHARED' ? 'Shared' : cultName(meta, key)}</button>)}</nav>
    {!open && before && <p class="codex-hint">Clear {cultName(meta, before)} to {PATRONS.indexOf(shelf as PatronKey) - 1 === PATRONS.indexOf(before) ? 'open these' : 'get closer to these'}.</p>}
    {open && shelf === 'BROTHERHOOD' && !minaOpen(meta) && <p class="codex-hint">{minaHint(meta)}</p>}
    <div class="codex-body"><div class="codex-lists">{column('BOONS', mine(BOON_CATALOG))}{column('BLIGHTS', mine(BLIGHT_CATALOG))}</div>
      <article>{item ? <><small>{item.kind} · {item.tier.toUpperCase()}{item.stackLimit > 1 ? ` · UP TO ${item.stackLimit}` : ''}</small><h3>{item.name}</h3><p>{item.description}</p><button type="button" class="event-go" onClick={() => onPractice(item.id)}>{practiced.has(item.id) ? 'PRACTICE AGAIN →' : 'PLAY TUTORIAL →'}</button></> : <p class="codex-empty">{open ? 'Pick one to read it, and to practice it on its own.' : 'Nothing to read here yet.'}</p>}</article></div></>}
  </section></div>;
}
