import { useMemo, useState } from 'preact/hooks';
import { assetRegistry, emojiAssetId } from '../assets/AssetRegistry';
import { COLOR_CATEGORIES, PRIMARY_CATEGORIES, SUB_CATEGORIES, type EmojiEntity } from '../data/emoji_taxonomy';
import { signatures } from '../meta/emojiSignature';
import { emojiLore, searchEmojis, type Lore } from '../meta/emojiLore';

const PAGE = 84, KINDS = { MAIN: 'Main', SUB: 'Subcategory', COLOR: 'Color' };
const picture = (emoji: EmojiEntity) => assetRegistry.resolve(emojiAssetId(emoji.hexcode))?.src ?? emoji.assetPath;
/** On a phone the card sits above the list, so bring it into view after a pick. */
export const showCard = () => requestAnimationFrame(() => document.querySelector('.codex article')?.scrollIntoView({ block: 'start' }));
/** Every emoji the scanner can ask for, and what it counts as. */
export function EmojiIndex({ catalog }: { catalog: readonly EmojiEntity[] }) {
  const [text, setText] = useState(''), [main, setMain] = useState(''), [sub, setSub] = useState(''), [color, setColor] = useState(''), [page, setPage] = useState(0);
  const [open, setOpen] = useState<{ emoji: EmojiEntity; lore: Lore[] } | null>(null);
  const found = useMemo(() => searchEmojis(catalog, text, main, sub, color), [catalog, text, main, sub, color]), pages = Math.max(1, Math.ceil(found.length / PAGE)), at = Math.min(page, pages - 1);
  // A new roll on every visit, also to the emoji already open.
  const visit = (emoji: EmojiEntity) => { setOpen({ emoji, lore: emojiLore(emoji, `${Math.random()}`) }); showCard(); };
  const choose = (label: string, value: string, set: (next: string) => void, list: readonly string[]) => <label>{label}<select value={value} onChange={event => { set(event.currentTarget.value); setPage(0); }}><option value="">Any</option>{list.map(one => <option key={one} value={one}>{one}</option>)}</select></label>;
  return <>
    <div class="index-find"><label class="index-text">SEARCH<input type="search" value={text} placeholder="Name, tag or category" onInput={event => { setText(event.currentTarget.value); setPage(0); }} /></label>
      {choose('MAIN', main, setMain, PRIMARY_CATEGORIES.filter(one => one !== 'Recent'))}{choose('SUB', sub, setSub, SUB_CATEGORIES)}{choose('COLOR', color, setColor, COLOR_CATEGORIES)}</div>
    <div class="codex-body index-body"><div class="index-list"><div class="index-grid">{found.slice(at * PAGE, (at + 1) * PAGE).map(emoji => <button key={emoji.hexcode} type="button" class={open?.emoji === emoji ? 'selected' : ''} aria-pressed={open?.emoji === emoji} aria-label={emoji.annotation} title={emoji.annotation} onClick={() => visit(emoji)}><img src={picture(emoji)} alt="" loading="lazy" /></button>)}</div>
      {found.length ? <div class="index-pages"><button type="button" disabled={at === 0} onClick={() => setPage(at - 1)}>← Back</button><span>{found.length.toLocaleString('en-US')} found · page {at + 1} of {pages}</span><button type="button" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>Next →</button></div> : <p class="codex-empty">Nothing matches. Try fewer words or set a filter back to Any.</p>}</div>
      <article class="index-card">{open ? <><div class="index-head"><img src={picture(open.emoji)} alt="" /><h3>{open.emoji.annotation}</h3></div>
        <p class="index-own">{signatures(catalog).get(open.emoji.hexcode)}</p>
        {open.lore.map(({ kind, name, line }) => <section key={`${kind}${name}`}><small>{KINDS[kind]}</small><strong>{name}</strong><p>{line}</p></section>)}
        {open.emoji.tags.length > 0 && <p class="index-tags">Also found by: {open.emoji.tags.slice(0, 12).join(', ')}</p>}</> : <p class="codex-empty">Pick an emoji to see what the scanner calls it.</p>}</article></div>
  </>;
}
