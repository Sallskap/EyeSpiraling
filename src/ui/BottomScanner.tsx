import type { FieldEntity, RoundStatus, SplitSide } from '../core/RoundEngine';
import type { EmojiEntity } from '../data/emoji_taxonomy';
import type { RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { OddOutCategories, ScannerClue } from '../mechanics/CultMechanics';
import { assetRegistry, emojiAssetId } from '../assets/AssetRegistry';
import { openMojiLineArtSvg } from '../assets/openmoji_variant';
import { useDraggableDock } from './useDraggableDock';
import { formatBlights } from './vitalSigns';

export interface BottomScannerProps {
  readonly target: FieldEntity | null;
  readonly additionalTargets?: readonly FieldEntity[];
  readonly remainingMs: number;
  readonly status: RoundStatus;
  readonly clue: ScannerClue;
  readonly visible: boolean;
  readonly hint?: string;
  readonly showTaxonomy: boolean;
  readonly oddOutClues: OddOutCategories | null;
  readonly showAllCategories?: boolean;
  readonly direction?: SplitSide;
  readonly directionalOnly?: boolean;
  readonly emojiOnly?: boolean;
  readonly scannerEmoji?: EmojiEntity | null;
  readonly blank?: boolean;
  readonly blights?: readonly string[];
  readonly temporaryBlightIds?: readonly string[];
  readonly maskedBadges?: readonly ('MAIN' | 'SUB' | 'COLOR')[];
  readonly forceCategoryMode?: boolean;
  readonly scannerDisabled?: boolean;
  readonly arenaBackground?: { readonly color: string; readonly light: boolean };
  readonly monochrome?: boolean;
  readonly modifierPreview?: { readonly name: string; readonly description: string; readonly iconSrc?: string } | null;
  readonly emojiCatalog?: readonly EmojiEntity[];
  readonly blindspotStacks?: number;
  readonly attributeLock?: boolean;
}

export function resolveBlindspotClues(target: EmojiEntity | undefined, activeTargets: readonly FieldEntity[], catalog: readonly EmojiEntity[], stacks: number, attributeLock = false) {
  if (!target) return [];
  const active = new Set(activeTargets.map(item => item.emoji.hexcode));
  const used = new Set<string>();
  const slots = [
    { slot: 'MAIN' as const, matches: (e: EmojiEntity) => target.primaryCategories.some(v => e.primaryCategories.includes(v)) },
    { slot: 'SUB' as const, matches: (e: EmojiEntity) => target.subCategories.some(v => e.subCategories.includes(v)) },
    { slot: 'COLOR' as const, matches: (e: EmojiEntity) => target.colorCategories.some(v => e.colorCategories.includes(v)), color: true },
  ];
  const entries = slots.flatMap(({ slot, matches, color }) => {
    const pool = catalog.filter(e => !active.has(e.hexcode) && !used.has(e.hexcode) && matches(e));
    if (color) pool.sort((a, b) => Number(a.colorCategories.length !== 1) - Number(b.colorCategories.length !== 1));
    const emoji = pool[0];
    if (!emoji) return [];
    used.add(emoji.hexcode);
    return [{ slot, emoji }];
  });
  const count = Math.min(Math.max(0, Math.floor(stacks) - 1), Math.max(0, entries.length - 1));
  const order = attributeLock ? ['SUB', 'COLOR', 'MAIN'] : ['MAIN', 'SUB', 'COLOR'];
  const masked = new Set(order.filter(slot => entries.some(entry => entry.slot === slot) && !(attributeLock && slot === 'MAIN')).slice(0, count));
  return entries.map(entry => ({ ...entry, masked: masked.has(entry.slot) }));
}

export function modifierPreviewState(modifier: { readonly name: string; readonly description?: string; readonly summary?: string }, iconSrc?: string) {
  return { name: modifier.name, description: modifier.summary ?? modifier.description ?? 'A modifier that changes the ritual rules.', iconSrc };
}

export function joinTargetClues(targets: readonly FieldEntity[], select: (target: FieldEntity) => readonly string[]): string {
  return targets.map(target => select(target).join(' · ') || '—').join(' / ');
}

export function activeScannerTargets(target: FieldEntity | null, additionalTargets: readonly FieldEntity[]): FieldEntity[] {
  return [target, ...additionalTargets].filter((entity): entity is FieldEntity => !!entity);
}

export function formatTargetWindow(remainingMs: number): string {
  return Number.isFinite(remainingMs) ? `${(Math.max(0, remainingMs) / 1000).toFixed(1)}s` : '—';
}

export function BottomScanner({ target, additionalTargets = [], remainingMs, status, clue, visible, hint = '', showTaxonomy, oddOutClues, showAllCategories = false, direction, directionalOnly = false, emojiOnly = false, scannerEmoji, blank = false, blights = [], temporaryBlightIds = [], maskedBadges = [], forceCategoryMode = false, scannerDisabled = false, arenaBackground, monochrome = false, modifierPreview = null, emojiCatalog = [], blindspotStacks = 0, attributeLock = false }: BottomScannerProps) {
  const dock = useDraggableDock('scanner');
  const activeTargets = activeScannerTargets(target, additionalTargets);
  const blindspotClues = blindspotStacks > 0 && !showTaxonomy && !forceCategoryMode && target ? resolveBlindspotClues(target.emoji, activeTargets, emojiCatalog, blindspotStacks, attributeLock) : [];
  const blindspotMode = blindspotClues.length > 0;
  const taxonomyMode = showTaxonomy || forceCategoryMode || blindspotMode;
  const targetSources = activeTargets.map(entity => assetRegistry.resolve(emojiAssetId(entity.emoji.hexcode))?.src);
  const clueSource = scannerEmoji ? assetRegistry.resolve(emojiAssetId(scannerEmoji.hexcode))?.src : undefined;
  const [targetIcons, setTargetIcons] = useState(targetSources);
  const [clueIcon, setClueIcon] = useState(clueSource);
  useEffect(() => {
    let cancelled = false;
    const convert = async (source: string | undefined) => {
      if (!monochrome || !source) return source;
      try {
        const response = await fetch(source);
        if (!response.ok) return source;
        const variant = openMojiLineArtSvg(await response.text());
        return variant ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(variant)}` : source;
      } catch { return source; }
    };
    setTargetIcons(targetSources);
    setClueIcon(clueSource);
    void Promise.all(targetSources.map(convert)).then(values => { if (!cancelled) setTargetIcons(values); });
    void convert(clueSource).then(value => { if (!cancelled) setClueIcon(value); });
    return () => { cancelled = true; };
  }, [targetSources.join('|'), clueSource, monochrome]);
  const targetStyle = arenaBackground ? { backgroundColor: arenaBackground.color, color: arenaBackground.light ? '#111' : '#eee' } : undefined;
  const multiTarget = activeTargets.length > 1;
  const main = !visible || maskedBadges.includes('MAIN') ? '—' : multiTarget ? joinTargetClues(activeTargets, entity => entity.emoji.primaryCategories) : oddOutClues ? `SHARED · ${oddOutClues.main}` : hint ? `SHARED · ${hint}` : target?.emoji.primaryCategories.join(' · ') ?? '—';
  const sub = !visible || maskedBadges.includes('SUB') ? '—' : multiTarget ? joinTargetClues(activeTargets, entity => entity.emoji.subCategories) : oddOutClues || hint ? `FIND OUTLIER · ${oddOutClues?.sub ?? ''}` : showAllCategories || clue === 'SUB' || clue === 'COLOR' ? target?.emoji.subCategories.join(' · ') ?? '—' : '—';
  const colorGroups = !visible || maskedBadges.includes('COLOR') ? [] : multiTarget ? activeTargets.map(entity => entity.emoji.colorCategories) : oddOutClues ? [[oddOutClues.color]] : hint ? [] : showAllCategories || clue === 'COLOR' ? [target?.emoji.colorCategories ?? []] : [];
  const timerLabel = status === 'ACTIVE' ? 'TARGET WINDOW' : status === 'READY' ? 'AWAITING RITUAL' : status === 'COMPLETE' ? 'RITUAL STABLE' : 'SIGNAL LOST';

  return (
    <aside ref={dock.panelRef} class="scanner dockable-panel" aria-label="Intruder scanner">
      <div ref={dock.handleRef as RefObject<HTMLDivElement>} class="scanner-heading"><span class="drag-grip-symbol">⠿</span>{modifierPreview?.iconSrc ? <img class="scanner-eye-modifier" src={modifierPreview.iconSrc} alt="" /> : <span class="scanner-eye">◉</span>} INTRUDER SCANNER</div>
      {modifierPreview ? <div class="scanner-target-icon scanner-modifier-preview" aria-label={`${modifierPreview.name} icon preview`}>{modifierPreview.iconSrc ? <img src={modifierPreview.iconSrc} alt={modifierPreview.name} /> : <span>{modifierPreview.name.match(/^\p{Extended_Pictographic}(?:\uFE0F)?/u)?.[0] ?? '◉'}</span>}</div> : scannerDisabled ? <div class="scanner-target-icon" aria-label="Scanner disabled"><span>SCANNER OFFLINE</span></div> : blank ? <div class="scanner-target-icon" aria-label="Scanner blank"><span>—</span></div> : directionalOnly ? null : emojiOnly ? <div class="scanner-target-icon" style={targetStyle} aria-label={scannerEmoji ? `Scanner emoji: ${scannerEmoji.annotation}` : 'Scanner emoji hidden'}>
        {multiTarget && <div class="scanner-target-images" aria-label="Active target previews">{activeTargets.map((entity, index) => <span class="scanner-target-image-segment" key={entity.id}>{index > 0 && <b class="scanner-target-separator">/</b>}{visible && targetIcons[index] ? <img src={targetIcons[index]} alt={entity.emoji.annotation} onError={() => setTargetIcons(current => current.map((src, imageIndex) => imageIndex === index ? undefined : src))} /> : <span>—</span>}</span>)}</div>}
        {visible && scannerEmoji ? <img class="scanner-clue-emoji" src={clueIcon} alt={scannerEmoji.annotation} /> : !multiTarget && <span>—</span>}
        {multiTarget && <div class="scanner-multi-clues"><span>MAIN <b>{joinTargetClues(activeTargets, entity => entity.emoji.primaryCategories)}</b></span><span>SUB <b>{joinTargetClues(activeTargets, entity => entity.emoji.subCategories)}</b></span><span>COLOR <b>{joinTargetClues(activeTargets, entity => entity.emoji.colorCategories)}</b></span></div>}
      </div> : blindspotMode ? <div class="scanner-blindspot-clues" aria-label="Converted category clues">{blindspotClues.map(({ slot, emoji, masked }) => <span class={`chip scanner-blindspot-clue${masked ? ' masked' : ''}`} key={slot}>{slot} <b>{masked || !visible ? '—' : <img src={assetRegistry.resolve(emojiAssetId(emoji.hexcode))?.src} alt={emoji.annotation} />}</b></span>)}</div> : taxonomyMode ? <>
        <div class="scanner-chips">
          <span class="chip">MAIN <b>{main}</b></span>
          <span class="chip">SUB <b>{sub}</b></span>
        </div>
        {multiTarget && <div class="scanner-target-images" aria-label="Active target previews">{activeTargets.map((entity, index) => <span class="scanner-target-image-segment" key={entity.id}>{index > 0 && <b class="scanner-target-separator">/</b>}{visible && targetIcons[index] ? <img src={targetIcons[index]} alt={entity.emoji.annotation} /> : <span>—</span>}</span>)}</div>}
        <div class="scanner-colors" aria-label="Target colors">
          {colorGroups.length ? colorGroups.flatMap((group, groupIndex) => [
            ...(groupIndex > 0 ? [<b class="scanner-target-separator" key={`sep-${groupIndex}`}>/</b>] : []),
            ...group.map(color => <span class={`color-chip color-${color.toLowerCase().replace(/[^a-z]+/g, '-')}`} key={`${groupIndex}-${color}`}>{color}</span>),
          ]) : <span class="color-empty">COLOR —</span>}
        </div>
      </> : <div class="scanner-target-icon" style={targetStyle} aria-label={target ? `Target emoji: ${target.emoji.annotation}` : 'No target'}>
        {visible && activeTargets.length ? <div class="scanner-target-images" aria-label="Active target previews">{activeTargets.map((entity, index) => <span class="scanner-target-image-segment" key={entity.id}>{index > 0 && <b class="scanner-target-separator">/</b>}{targetIcons[index] ? <img src={targetIcons[index]} alt={entity.emoji.annotation} onError={() => setTargetIcons(current => current.map((src, imageIndex) => imageIndex === index ? undefined : src))} /> : <span>—</span>}</span>)}</div> : <span>—</span>}
      </div>}
      {!scannerDisabled && !blank && direction && !multiTarget && <div class="scanner-direction" aria-label={`Target is on the ${direction.toLowerCase()} side`}>{direction === 'LEFT' ? '← LEFT SIDE' : 'RIGHT SIDE →'}</div>}
      {!scannerDisabled && !blank && !directionalOnly && !emojiOnly && visible && scannerEmoji && <div class="scanner-clue-icon" style={targetStyle} aria-label={`Cluster clue: ${scannerEmoji.annotation}`}><img src={clueIcon} alt={scannerEmoji.annotation} /></div>}
      {!scannerDisabled && <div class="scanner-timer"><span>{timerLabel}</span><strong>{status === 'ACTIVE' ? formatTargetWindow(remainingMs) : '—'}</strong></div>}
      {modifierPreview && <div class="scanner-modifier-description" role="status" aria-live="polite"><strong>{modifierPreview.name}</strong><p>{modifierPreview.description}</p></div>}
      {!scannerDisabled && blights.length > 0 && <div class="scanner-blights" aria-label="Active Blights">{formatBlights(blights, temporaryBlightIds)}</div>}
    </aside>
  );
}
