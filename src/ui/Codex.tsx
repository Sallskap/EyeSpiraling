import { useState } from 'preact/hooks';
import { BLIGHT_CATALOG, BOON_CATALOG } from '../modifiers/ModifierCatalog';
import type { EmojiEntity } from '../data/emoji_taxonomy';
import { EmojiIndex } from './EmojiIndex';
import type { IModifierDefinition } from '../modifiers/ModifierHooks';
import { CULT_NAMES, PATRONS, homeOf, type MetaSave, type PatronKey } from '../meta/progress';

type Shelf = PatronKey | 'SHARED';
/** Every Boon and Blight, by patron. What is still locked says who to clear for it. */
export function Codex({ meta, start, catalog, onPractice, onClose }: { meta: MetaSave; catalog: readonly EmojiEntity[]; start?: Shelf; onPractice: (id: string) => void; onClose: () => void }) {
  const [shelf, setShelf] = useState<Shelf>(start ?? 'SHARED'), [picked, setPicked] = useState<string | null>(null), [emojis, setEmojis] = useState(false);
  const open = shelf === 'SHARED' || meta.cults[shelf].unlocked, before = shelf === 'SHARED' ? null : PATRONS.find(key => meta.cults[key].unlocked && !meta.cults[key].goodEndingCleared) ?? PATRONS[PATRONS.indexOf(shelf) - 1];
  const mine = (list: readonly IModifierDefinition[]) => list.filter(item => homeOf(item.id) === (shelf === 'SHARED' ? null : shelf)), item = open ? [...BOON_CATALOG, ...BLIGHT_CATALOG].find(one => one.id === picked) : undefined, practiced = new Set(meta.codex.completedTutorials);
  const all = BOON_CATALOG.length + BLIGHT_CATALOG.length;
  const column = (title: string, list: readonly IModifierDefinition[]) => <div><h3>{title} · {list.length}</h3>{list.map(one => <button key={one.id} type="button" class={picked === one.id ? 'selected' : ''} disabled={!open} aria-pressed={picked === one.id} onClick={() => setPicked(one.id)}>{open ? <>{one.name}{practiced.has(one.id) && <i aria-label="practiced"> ✓</i>}</> : '🔒 Locked'}<small>{one.tier}</small></button>)}</div>;
  return <div class="menu-backdrop codex-backdrop" data-patron={shelf}><section class="menu-panel codex" role="dialog" aria-modal="true" aria-labelledby="codex-title">
    <header><h2 id="codex-title">MASTERY CODEX</h2><span>{emojis ? `${catalog.length.toLocaleString('en-US')} emojis` : `${practiced.size} of ${all} practiced`}</span><button type="button" onClick={onClose} aria-label="Close Codex">×</button></header>
    <div class="codex-tabs" role="tablist"><button type="button" role="tab" aria-selected={!emojis} class={emojis ? '' : 'selected'} onClick={() => setEmojis(false)}>BOONS &amp; BLIGHTS</button><button type="button" role="tab" aria-selected={emojis} class={emojis ? 'selected' : ''} onClick={() => setEmojis(true)}>EMOJI INDEX</button></div>
    {emojis ? <EmojiIndex catalog={catalog} /> : <>
    <nav>{(['SHARED', ...PATRONS] as Shelf[]).map(key => <button key={key} type="button" data-patron={key} class={shelf === key ? 'selected' : ''} aria-pressed={shelf === key} onClick={() => { setShelf(key); setPicked(null); }}>{key !== 'SHARED' && !meta.cults[key].unlocked ? '🔒 ' : ''}{key === 'SHARED' ? 'Shared' : CULT_NAMES[key]}</button>)}</nav>
    {!open && before && <p class="codex-hint">Clear {CULT_NAMES[before]} to {PATRONS.indexOf(shelf as PatronKey) - 1 === PATRONS.indexOf(before) ? 'open these' : 'get closer to these'}.</p>}
    <div class="codex-body"><div class="codex-lists">{column('BOONS', mine(BOON_CATALOG))}{column('BLIGHTS', mine(BLIGHT_CATALOG))}</div>
      <article>{item ? <><small>{item.kind} · {item.tier.toUpperCase()}{item.stackLimit > 1 ? ` · UP TO ${item.stackLimit}` : ''}</small><h3>{item.name}</h3><p>{item.description}</p><button type="button" class="event-go" onClick={() => onPractice(item.id)}>{practiced.has(item.id) ? 'PRACTICE AGAIN →' : 'PLAY TUTORIAL →'}</button></> : <p class="codex-empty">{open ? 'Pick one to read it, and to practice it on its own.' : 'Nothing to read here yet.'}</p>}</article></div></>}
  </section></div>;
}
