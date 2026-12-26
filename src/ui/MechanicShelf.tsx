import { useState } from 'preact/hooks';
import { minaHint } from './Progress';
import { cultChanged, cultName, minaOpen, CULT_ORDER, PATRONS, type CultKey, type MetaSave, type PatronKey } from '../meta/progress';
import { MECHANICS, mechanicOpen, type Mechanic } from '../practice/mechanics';
import { showCard } from './EmojiIndex';

/** Every way the game changes, by who brings it. What this save cannot meet yet stays shut. */
export function MechanicShelf({ meta, onPractice }: { meta: MetaSave; onPractice: (id: string) => void }) {
  const [shelf, setShelf] = useState<CultKey | 'START'>('START'), [picked, setPicked] = useState<string | null>(null), done = new Set(meta.codex.completedTutorials);
  const open = shelf === 'START' || meta.cults[shelf].unlocked, mine = MECHANICS.filter(one => one.home === (shelf === 'START' ? null : shelf)), item = open ? mine.find(one => one.id === picked) : undefined;
  const before = shelf === 'START' || open ? null : shelf === 'HOMECOMING' ? 'all six patrons' : cultName(meta, PATRONS[PATRONS.indexOf(shelf) - 1]!);
  const column = (title: string, list: readonly Mechanic[]) => list.length > 0 && <div><h3>{title} · {list.length}</h3>{list.map(one => <button key={one.id} type="button" class={picked === one.id ? 'selected' : ''} disabled={!mechanicOpen(meta, one)} aria-pressed={picked === one.id} onClick={() => { setPicked(one.id); showCard(); }}>{mechanicOpen(meta, one) ? <>{one.name}{done.has(one.id) && <i aria-label="practiced"> ✓</i>}</> : '🔒 Locked'}<small>{one.kind === 'SIDE GAME' ? 'Side game' : one.kind === 'BOSS' ? 'Boss' : 'Mode'}</small></button>)}</div>;
  return <>
    <nav>{(['START', ...CULT_ORDER] as const).map(key => <button key={key} type="button" data-patron={key} data-changed={PATRONS.includes(key as PatronKey) && cultChanged(meta, key as PatronKey) || undefined} class={`${PATRONS.includes(key as PatronKey) ? 'cult-button ' : ''}${shelf === key ? 'selected' : ''}`} aria-pressed={shelf === key} onClick={() => { setShelf(key); setPicked(null); }}>{key !== 'START' && !meta.cults[key].unlocked ? '🔒 ' : ''}{key === 'START' ? 'Basics' : cultName(meta, key)}</button>)}</nav>
    {before && <p class="codex-hint">Clear {before} to open these.</p>}
    {open && shelf === 'BROTHERHOOD' && !minaOpen(meta) && <p class="codex-hint">{minaHint(meta)}</p>}
    <div class="codex-body"><div class="codex-lists">{column('HOW YOU PLAY', mine.filter(one => one.kind !== 'BOSS'))}{column('BOSS RULES', mine.filter(one => one.kind === 'BOSS'))}</div>
      <article>{item ? <><small>{item.kind}{shelf === 'START' ? '' : ` · ${cultName(meta, shelf).toUpperCase()}`}</small><h3>{item.name}</h3><p>{item.text}</p><button type="button" class="event-go" onClick={() => onPractice(item.id)}>{done.has(item.id) ? 'PRACTICE AGAIN →' : 'PLAY TUTORIAL →'}</button></> : <p class="codex-empty">{open ? 'Pick one to read it, and to practice it on its own.' : 'You will meet these later.'}</p>}</article></div>
  </>;
}
