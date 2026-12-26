import type { FieldEntity, RoundStatus, SplitSide } from '../core/RoundEngine';
import type { ActiveModeComposition } from '../modifiers/ModifierRuntime';
import { modeCompositionHas } from '../modifiers/ModifierRuntime';
import type { EmojiEntity } from '../data/emoji_taxonomy';
import type { RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { OddOutCategories, ScannerClue } from '../mechanics/CultMechanics';
import { assetRegistry, emojiAssetId } from '../assets/AssetRegistry';
import { openMojiLineArtSvg } from '../assets/openmoji_variant';
import { defaultScannerPosition, useDraggableDock } from './useDraggableDock';
import { formatBlights } from './vitalSigns';
import { formatAllSynergies } from '../modifiers/SynergyReveal';

export interface BottomScannerProps {
  /** False keeps the panels where they are put, and out of the way of the others. */
  readonly docked?: boolean;
  readonly modeComposition?: ActiveModeComposition;
  /** Who is watching, and what they have to say. */
  readonly patron?: { readonly name: string; readonly src: string; readonly line: string } | null;
  readonly bossCycleIds?: readonly string[];
  readonly synergyIds?: readonly string[];
  readonly ownedModifierIds?: readonly string[];
  readonly target: FieldEntity | null;
  readonly additionalTargets?: readonly FieldEntity[];
  readonly remainingMs: number;
  readonly status: RoundStatus;
  readonly clue: ScannerClue;
  readonly visible: boolean;
  readonly comboVisualFlip?: boolean;
  readonly oddOutVisible?: boolean;
  readonly hint?: string;
  readonly showTaxonomy: boolean;
  readonly oddOutClues: OddOutCategories | null;
  readonly scannerMechanics?: readonly ('OddOut' | 'EyeSpy')[];
  readonly showAllCategories?: boolean;
  readonly direction?: SplitSide;
  readonly directionalOnly?: boolean;
  readonly emojiOnly?: boolean;
  readonly scannerEmoji?: EmojiEntity | null;
  readonly blank?: boolean;
  readonly blights?: readonly string[];
  readonly temporaryBlightIds?: readonly string[];
  readonly maskedBadges?: readonly ('MAIN' | 'SUB' | 'COLOR')[];
  readonly subTagScrambleStacks?: number;
  /** Chromatic Blindness: each copy hides one color of the target. */
  readonly chromaticStacks?: number;
  readonly subTagTetherStacks?: number;
  readonly forceCategoryMode?: boolean;
  readonly scannerDisabled?: boolean;
  readonly arenaBackground?: { readonly color: string; readonly light: boolean };
  readonly monochrome?: boolean;
  readonly modifierPreview?: { readonly name: string; readonly description: string; readonly iconSrc?: string; readonly componentSynergies?: readonly string[]; readonly partPreview?: { readonly icon: string; readonly color: string; readonly rotationDeg: number; readonly flipX: boolean; readonly flipY: boolean } } | null;
  /** The preview was clicked: it stays, and in a live round the clue stays with it. */
  readonly previewPinned?: boolean;
  readonly onUnpin?: () => void;
  readonly emojiCatalog?: readonly EmojiEntity[];
  readonly blindspotStacks?: number;
  readonly attributeLock?: boolean;
  readonly sealBreakerStacks?: number;
  /** Crisp Telemetry: colors stay readable, one per copy. */
  readonly crispTelemetry?: boolean;
  readonly crispCopies?: number;
  readonly scrambledFrequencies?: boolean;
  readonly scrambleEpoch?: number;
  readonly hideAllScanners?: boolean;
  /** 0-1: how much of the clue a boss has left readable. */
  readonly fade?: number;
  /** Events: the main category beside the picture, a clue that nothing can hide, and a clue lingering faintly. */
  readonly keepMain?: boolean;
  readonly guard?: 'MAIN' | 'SUB' | 'COLOR';
  readonly guardedText?: string;
  readonly afterimage?: boolean;
  /** Static Flicker is on the beat, even while the picture shows. */
  readonly flickering?: boolean;
}

export const SCANNER_Z_INDEX = 200;
export const SCANNER_INSPECTION_Z_INDEX = 10_001;
export const CATEGORY_MODE_BLIGHT_IDS = [
  'BLINDSPOT', 'CHROMATIC_BLINDNESS', 'SUB_TAG_SCRAMBLE',
  'BLIND_HORIZON', 'SCRAMBLED_FREQUENCIES', 'COMPLETE_ECLIPSE', 'SEAL_BREAKER',
  'DIRECTIONAL_INDICATION', 'STATIC_FLICKER',
] as const;
const categoryModeBlightIds = new Set<string>(CATEGORY_MODE_BLIGHT_IDS);
export function scannerBlightsForceCategoryMode(blights: readonly string[]): boolean {
  return blights.some(id => categoryModeBlightIds.has(id));
}
export function scannerInventoryForcesCategoryMode(boons: readonly string[], blights: readonly string[]): boolean {
  void boons;
  return scannerBlightsForceCategoryMode(blights);
}

export function effectiveSubTagScrambleStacks(scrambleStacks: number, tetherStacks: number): number {
  const scramble = Number.isFinite(scrambleStacks) ? Math.max(0, Math.floor(scrambleStacks)) : 0;
  const tether = Number.isFinite(tetherStacks) ? Math.max(0, Math.floor(tetherStacks)) : 0;
  return Math.max(0, scramble - tether);
}

export function applySubTagTether(maskedBadges: readonly ('MAIN' | 'SUB' | 'COLOR')[], scrambleStacks: number, tetherStacks: number): ('MAIN' | 'SUB' | 'COLOR')[] {
  const scramble = Number.isFinite(scrambleStacks) ? Math.max(0, Math.floor(scrambleStacks)) : 0;
  const tether = Number.isFinite(tetherStacks) ? Math.max(0, Math.floor(tetherStacks)) : 0;
  const spareTethers = Math.max(0, tether - scramble);
  if (!spareTethers || !maskedBadges.includes('SUB')) return [...maskedBadges];
  const restored = [...maskedBadges];
  restored.splice(restored.indexOf('SUB'), 1);
  return restored;
}

export function attributeLockAppliesToScanner(attributeLock: boolean, sealBreakerStacks: number, unitIndex: number): boolean {
  void unitIndex;
  const breakers = Number.isFinite(sealBreakerStacks) ? Math.max(0, Math.floor(sealBreakerStacks)) : 0;
  return attributeLock && breakers < 1;
}

/** Hides `count` of these clues, always the same ones for the same target. One more copy hides one more. Null stands for a hidden one. */
export function hideClues<T extends string>(values: readonly T[], count: number, seed: string): (T | null)[] {
  const weigh = (value: string) => { let hash = 2_166_136_261; for (const char of `${seed}:${value}`) hash = Math.imul(hash ^ char.codePointAt(0)!, 16_777_619); return (hash ^ hash >>> 15) >>> 0; };
  const gone = new Set([...values].sort((a, b) => weigh(a) - weigh(b)).slice(0, Math.max(0, Math.floor(count) || 0)));
  return values.map(value => gone.has(value) ? null : value);
}
/** Which clues your Boons keep readable when something hides them: Attribute Lock the main category, Sub-Tag Tether the subcategory, Crisp Telemetry the color. */
export function protectedClues(boons: { readonly attributeLock: boolean; readonly tethers: number; readonly crisp: boolean }, blights: { readonly sealBreakers: number; readonly scrambles: number; readonly blindspots: number }): Readonly<Record<'MAIN' | 'SUB' | 'COLOR', boolean>> {
  if (blindspotOverridesScannerProtection(blights.blindspots)) return { MAIN: false, SUB: false, COLOR: false };
  return { MAIN: attributeLockAppliesToScanner(boons.attributeLock, blights.sealBreakers, 1), SUB: boons.tethers > 0 && boons.tethers >= blights.scrambles, COLOR: boons.crisp };
}

export function resolveBlindspotMaskedBadges(stacks: number, attributeLock: boolean, sealBreakerStacks: number, unitIndex: number): ('MAIN' | 'SUB' | 'COLOR')[] {
  void unitIndex;
  const safeStacks = Number.isFinite(stacks) ? Math.max(0, Math.floor(stacks)) : 0;
  const count = Math.min(2, Math.max(0, safeStacks - 1));
  const breakers = Number.isFinite(sealBreakerStacks) ? Math.max(0, Math.floor(sealBreakerStacks)) : 0;
  const sealBreakerActive = breakers > 0;
  const lockActive = attributeLock && !sealBreakerActive && safeStacks < 3;
  const order: ('MAIN' | 'SUB' | 'COLOR')[] = lockActive ? ['SUB', 'COLOR', 'MAIN'] : ['MAIN', 'SUB', 'COLOR'];
  const masked = order.filter(slot => !(lockActive && slot === 'MAIN')).slice(0, count);
  if (sealBreakerActive && !masked.includes('MAIN')) masked.push('MAIN');
  return masked;
}

export function scannerCardBounds(viewportWidth: number, viewportHeight: number, targetCount = 1, columns = 1, gap = 10) {
  const rows = Math.max(1, Math.ceil(targetCount / Math.max(1, columns)));
  const rowHeight = (viewportHeight - 24 - gap * (rows - 1)) / rows;
  const width = Math.max(1, Math.min(260, viewportWidth - 24));
  const minWidth = Math.min(220, width);
  const minHeight = Math.min(180, Math.max(1, viewportHeight - 24));
  return {
    width,
    minWidth,
    minHeight,
    maxHeight: Math.max(minHeight, Math.min(420, Math.floor(rowHeight))),
  };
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
  const lockActive = attributeLock && stacks < 3;
  const order = lockActive ? ['SUB', 'COLOR', 'MAIN'] : ['MAIN', 'SUB', 'COLOR'];
  const masked = new Set(order.filter(slot => entries.some(entry => entry.slot === slot) && !(lockActive && slot === 'MAIN')).slice(0, count));
  return entries.map(entry => ({ ...entry, masked: masked.has(entry.slot) }));
}

export function blindspotOverridesScannerProtection(stacks: number): boolean { return stacks >= 3; }
export function blindspotForcesCategoryMode(stacks: number): boolean { return stacks > 0; }

export function scannerIsModifierInspection(unitIndex: number, modifierPreview: BottomScannerProps['modifierPreview']): boolean {
  return unitIndex === 1 && modifierPreview !== null && modifierPreview !== undefined;
}

export function modifierPreviewState(modifier: { readonly name: string; readonly description?: string; readonly summary?: string }, iconSrc?: string, componentSynergies?: readonly string[]) {
  return { name: modifier.name, description: modifier.summary ?? modifier.description ?? 'A modifier that changes the ritual rules.', iconSrc,
    ...(componentSynergies?.length ? { componentSynergies: [...componentSynergies] } : {}) };
}

export function activeScannerTargets(target: FieldEntity | null, additionalTargets: readonly FieldEntity[]): FieldEntity[] {
  return [target, ...additionalTargets].filter((entity): entity is FieldEntity => !!entity);
}

export function scannerPanelStorageKey(targetId: string | null): string {
  return `scanner-${targetId ?? 'primary'}`;
}

export function scrambledTagOrder(seed: string): ('MAIN' | 'SUB' | 'COLOR')[] {
  const tags: ('MAIN' | 'SUB' | 'COLOR')[] = ['MAIN', 'SUB', 'COLOR'];
  let hash = 2166136261;
  for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  for (let index = tags.length - 1; index > 0; index -= 1) {
    hash = (Math.imul(hash, 1664525) + 1013904223) >>> 0;
    const swap = hash % (index + 1);
    [tags[index], tags[swap]] = [tags[swap]!, tags[index]!];
  }
  return tags;
}

export function formatTargetWindow(remainingMs: number): string {
  return Number.isFinite(remainingMs) ? `${(Math.max(0, remainingMs) / 1000).toFixed(1)}s` : '—';
}

export function BottomScanner(props: BottomScannerProps) {
  const [scrambleEpoch, setScrambleEpoch] = useState(0);
  const [viewportSize, setViewportSize] = useState(() => typeof window === 'undefined' ? { width: 1_200, height: 800 } : { width: window.innerWidth, height: window.innerHeight });
  useEffect(() => {
    if (!props.scrambledFrequencies) { setScrambleEpoch(0); return; }
    const timer = window.setInterval(() => setScrambleEpoch(epoch => epoch + 1), 650);
    return () => window.clearInterval(timer);
  }, [props.scrambledFrequencies]);
  useEffect(() => {
    const resize = () => setViewportSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  const targets = activeScannerTargets(props.target, props.additionalTargets ?? []);
  if (targets.length <= 1) {
    const cardBounds = scannerCardBounds(viewportSize.width, viewportSize.height);
    const cardStyle = { width: `${cardBounds.width}px`, minWidth: `${cardBounds.minWidth}px`, minHeight: `${cardBounds.minHeight}px`, maxWidth: `${cardBounds.width}px`, maxHeight: `${cardBounds.maxHeight}px`, boxSizing: 'border-box' as const };
    return <ScannerUnit {...props} attributeLock={attributeLockAppliesToScanner(props.attributeLock ?? false, props.sealBreakerStacks ?? 0, 1)} style={cardStyle} defaultPanelHeight={cardBounds.maxHeight} scrambleEpoch={scrambleEpoch} target={targets[0] ?? null} additionalTargets={[]} panelKey={targets[0]?.id ?? 'primary'} singlePanel />;
  }
  const layout = scannerPanelGrid(targets.length, viewportSize.width);
  const cardBounds = scannerCardBounds(viewportSize.width, viewportSize.height, targets.length, layout.columns);
  const cardStyle = { width: `${cardBounds.width}px`, minWidth: `${cardBounds.minWidth}px`, minHeight: `${cardBounds.minHeight}px`, maxWidth: `${cardBounds.width}px`, maxHeight: `${cardBounds.maxHeight}px`, boxSizing: 'border-box' as const };
  const [primaryTarget, ...additionalTargets] = targets;
  return <>
    <ScannerUnit style={cardStyle} defaultPanelHeight={cardBounds.maxHeight} {...props} attributeLock={attributeLockAppliesToScanner(props.attributeLock ?? false, props.sealBreakerStacks ?? 0, 1)} scrambleEpoch={scrambleEpoch} target={primaryTarget!} additionalTargets={[]} direction={props.direction ? primaryTarget!.side ?? props.direction : undefined} unitIndex={1} defaultColumns={layout.columns} panelKey={primaryTarget!.id} singlePanel />
    <div class="scanner-stack" style={{ zIndex: SCANNER_Z_INDEX, inset: '0', width: 'auto', height: 'auto' }} aria-label="Additional intruder scanners">
      {additionalTargets.map((target, index) => <ScannerUnit key={target.id} style={cardStyle} defaultPanelHeight={cardBounds.maxHeight} {...props} attributeLock={attributeLockAppliesToScanner(props.attributeLock ?? false, props.sealBreakerStacks ?? 0, index + 2)} modifierPreview={null} scrambleEpoch={scrambleEpoch} target={target} additionalTargets={[]} direction={props.direction ? target.side ?? props.direction : undefined} unitIndex={index + 2} defaultColumns={layout.columns} panelKey={target.id} />)}
    </div>
  </>;
}

export function scannerPanelGrid(count: number, viewportWidth: number, gap = 10): { readonly columns: number; readonly width: number; readonly slots: readonly { readonly column: number; readonly row: number }[] } {
  const width = Math.max(1, Math.min(900, viewportWidth * 0.92));
  const cardWidth = Math.min(260, Math.max(180, width - 24));
  const columns = Math.max(1, Math.min(Math.max(1, count), Math.floor((width - 8 + gap) / (cardWidth + gap))));
  return { columns, width, slots: Array.from({ length: Math.max(0, count) }, (_, index) => ({ column: index % columns + 1, row: Math.floor(index / columns) + 1 })) };
}

/** Scanners sit in the empty strip under the field, right to left, when the window is tall enough to hold them there. */
export function scannerSlotBelowField(index: number, field: { left: number; right: number; bottom: number }, viewportHeight: number, panelWidth: number, gap = 12): { left: number; top: number } | null {
  const top = field.bottom + gap;
  if (viewportHeight - top < 180) return null;
  const left = field.right - panelWidth - index * (panelWidth + gap);
  return left >= field.left - 4 ? { left, top } : null;
}
function belowField(index: number, viewportHeight: number, panelWidth: number) {
  const rect = document.querySelector('.field-footer')?.getBoundingClientRect();
  return rect?.width ? scannerSlotBelowField(index, { left: rect.left, right: rect.right, bottom: rect.bottom + window.scrollY }, viewportHeight, panelWidth) : null;
}

function PatronSays({ patron, idle = false }: { patron: NonNullable<BottomScannerProps['patron']>; idle?: boolean }) {
  return <div class={`scanner-patron${idle ? ' idle' : ''}`}><img src={patron.src} alt={patron.name} /><p>{patron.line}</p></div>;
}

function ScannerUnit({ crispCopies = 1, chromaticStacks = 0, docked = true, previewPinned = false, onUnpin, modeComposition, patron, bossCycleIds = [], synergyIds = [], ownedModifierIds = [], target, additionalTargets = [], remainingMs, status, clue, visible, comboVisualFlip = false, oddOutVisible = true, hint = '', showTaxonomy, oddOutClues, scannerMechanics = target?.scannerMechanics ?? [], showAllCategories = false, direction, directionalOnly = false, emojiOnly = false, scannerEmoji, blank = false, blights = [], temporaryBlightIds = [], maskedBadges = [], subTagScrambleStacks = 0, subTagTetherStacks = 0, forceCategoryMode = false, scannerDisabled = false, arenaBackground, monochrome = false, modifierPreview = null, emojiCatalog = [], blindspotStacks = 0, attributeLock = false, sealBreakerStacks = 0, crispTelemetry = false, scrambledFrequencies = false, scrambleEpoch = 0, hideAllScanners = false, fade = 1, flickering = false, keepMain = false, guard, guardedText, afterimage = false, unitIndex = 1, defaultColumns = 1, defaultPanelHeight = 420, panelKey = 'primary', style, singlePanel = false }: BottomScannerProps & { unitIndex?: number; defaultColumns?: number; defaultPanelHeight?: number; panelKey?: string; style?: Record<string, string | number>; singlePanel?: boolean }) {
  const dock = useDraggableDock(scannerPanelStorageKey(panelKey), docked, {
    coordinateSpace: 'viewport',
    defaultPosition: (width, height, panelWidth) => belowField(unitIndex - 1, height, panelWidth) ?? defaultScannerPosition(unitIndex - 1, width, height, panelWidth, defaultPanelHeight, defaultColumns),
  });
  const activeTargets = activeScannerTargets(target, additionalTargets), inspecting = !!modifierPreview && !(previewPinned && status === 'ACTIVE');
  const crispEffective = crispTelemetry && !blindspotOverridesScannerProtection(blindspotStacks);
  const effectiveMaskedBadges = applySubTagTether([...new Set([...maskedBadges, ...resolveBlindspotMaskedBadges(blindspotStacks, attributeLock, sealBreakerStacks, unitIndex)])], subTagScrambleStacks, subTagTetherStacks);
  const blindspotClues = !crispEffective && blindspotStacks > 0 && !showTaxonomy && !forceCategoryMode && target ? resolveBlindspotClues(target.emoji, activeTargets, emojiCatalog, blindspotStacks, attributeLockAppliesToScanner(attributeLock, sealBreakerStacks, unitIndex)) : [];
  const blindspotMode = blindspotClues.length > 0;
  const hasOddOut = modeCompositionHas(modeComposition, 'OddOut') || scannerMechanics.includes('OddOut');
  const hasEyeSpy = modeCompositionHas(modeComposition, 'EyeSpy') || scannerMechanics.includes('EyeSpy');
  const scannerVisible = (visible || afterimage) && (!hasOddOut || oddOutVisible);
  const scannerClue = hasEyeSpy ? clue : 'COLOR';
  const localOddOutClues = hasOddOut ? oddOutClues : null;
  const localHint = hasOddOut ? hint : '';
  const guards = protectedClues({ attributeLock, tethers: subTagTetherStacks, crisp: crispTelemetry }, { sealBreakers: sealBreakerStacks, scrambles: subTagScrambleStacks, blindspots: blindspotStacks });
  // Nothing to read, for whatever reason: the clues that are protected come up as categories until it is back.
  const dark = scannerDisabled || blank || directionalOnly || (emojiOnly ? !(scannerVisible && scannerEmoji) : !scannerVisible), rescued = status === 'ACTIVE' && !!target && dark && (guards.MAIN || guards.SUB || guards.COLOR);
  const taxonomyMode = !comboVisualFlip && (showTaxonomy || hasOddOut || hasEyeSpy || !!modeComposition?.scannerLayer || forceCategoryMode || blindspotMode);
  // Clue cards are tall already: there the patron only looks out of the heading, and keeps quiet.
  const clues = taxonomyMode || rescued;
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
  const main = (dark || effectiveMaskedBadges.includes('MAIN')) && !guards.MAIN ? '—' : localOddOutClues ? `SHARED · ${localOddOutClues.main}` : localHint ? `SHARED · ${localHint}` : target?.emoji.primaryCategories.join(' · ') ?? '—';
  const clueSeed = `${target?.id}:${target?.emoji.hexcode}`, scrambled = effectiveSubTagScrambleStacks(subTagScrambleStacks, subTagTetherStacks);
  const subs = hideClues(localOddOutClues ? [localOddOutClues.sub] : target?.emoji.subCategories ?? [], scrambled, clueSeed), subText = subs.some(Boolean) ? subs.map(one => one ?? '—').join(' · ') : '—';
  const sub = (dark || effectiveMaskedBadges.includes('SUB')) && !guards.SUB ? '—' : localOddOutClues || localHint ? `FIND OUTLIER · ${localOddOutClues ? subText : ''}` : showAllCategories || scannerClue === 'SUB' || scannerClue === 'COLOR' ? subText : '—';
  const colorsHidden = dark || effectiveMaskedBadges.includes('COLOR'), keptColors = guards.COLOR ? Math.max(1, crispCopies) : 0;
  const allColors: readonly string[] = localOddOutClues ? [localOddOutClues.color] : target?.emoji.colorCategories ?? [], colors = hideClues(allColors, Math.min(chromaticStacks, Math.max(0, allColors.length - keptColors)), clueSeed);
  const showsColors = !!localOddOutClues || !localHint && (crispEffective || showAllCategories || scannerClue === 'COLOR');
  const colorGroups: (string | null)[][] = !showsColors || colorsHidden && !guards.COLOR || !colors.some(Boolean) ? [] : [colorsHidden ? colors.filter(Boolean).slice(0, keptColors) : colors];
  const scrambledTags = scrambledTagOrder(`${target?.id ?? 'no-target'}:${scrambleEpoch}`);
  // The bar measures against the longest time seen for this target.
  const windowRef = useRef({ id: '', longest: 1 });
  if (windowRef.current.id !== (target?.id ?? '')) windowRef.current = { id: target?.id ?? '', longest: 1 };
  if (Number.isFinite(remainingMs)) windowRef.current.longest = Math.max(windowRef.current.longest, remainingMs);
  const windowLeft = Math.max(0, Math.min(1, remainingMs / windowRef.current.longest));
  const urgent = status === 'ACTIVE' && remainingMs <= 1_500;
  const timerLabel = status === 'ACTIVE' ? 'TARGET WINDOW' : status === 'READY' ? 'AWAITING RITUAL' : status === 'COMPLETE' ? 'RITUAL STABLE' : 'SIGNAL LOST';

  const ownClue = (which: 'MAIN' | 'SUB' | 'COLOR') => target && (which === 'MAIN' ? target.emoji.primaryCategories : which === 'SUB' ? target.emoji.subCategories : target.emoji.colorCategories).join(' · ');
  const pinnedName = useRef<string | null>(null);
  useEffect(() => { if (!previewPinned || !modifierPreview || pinnedName.current === modifierPreview.name) return; pinnedName.current = modifierPreview.name; if (dock.panelRef.current) dock.panelRef.current.scrollTop = 0; }, [previewPinned, modifierPreview?.name]);
  const kept = status !== 'ACTIVE' || inspecting ? [] : [...(keepMain && !taxonomyMode ? [{ label: 'MAIN', text: ownClue('MAIN') }] : []), ...(guard ? [{ label: `KEPT ${guard}`, text: guardedText && hasOddOut ? guardedText : ownClue(guard) ?? guardedText }] : [])].filter(item => item.text);

  return (
    <aside ref={dock.panelRef} data-static-flicker={flickering ? (visible ? 'on' : 'blank') : undefined} data-synergies={synergyIds?.join(' ')} data-boss-cycles={bossCycleIds.join(' ')} class={`scanner dockable-panel${singlePanel ? ' scanner-top-layer' : ''}${scannerIsModifierInspection(unitIndex, modifierPreview) ? ' scanner-modifier-inspection' : ''}${fade < 1 ? ' scanner-faded' : ''}${afterimage && !visible ? ' scanner-afterimage' : ''}`} style={{ ...style, ...(singlePanel ? { zIndex: SCANNER_Z_INDEX } : {}), ...(hideAllScanners ? { display: 'none' } : {}) }} aria-label={`Intruder scanner ${unitIndex}`} aria-hidden={hideAllScanners}>
      <button ref={dock.secondaryHandleRef as RefObject<HTMLButtonElement>} class="drag-grip dock-secondary-grip" type="button" aria-label="Alternate drag handle for scanner panel" onPointerDown={event => event.stopPropagation()}>⠿</button><div class="scanner-heading"><button ref={dock.handleRef as RefObject<HTMLButtonElement>} class="drag-grip" type="button" aria-label="Drag scanner panel" title="Drag scanner panel" onPointerDown={event => event.stopPropagation()}>⠿</button>{modifierPreview?.iconSrc ? <img class="scanner-eye-modifier" src={modifierPreview.iconSrc} alt="" /> : <span class="scanner-eye">◉</span>} INTRUDER SCANNER{activeTargets.length > 0 ? ` · ${unitIndex}` : ''}{patron && unitIndex === 1 && status === 'ACTIVE' && clues && <img class="scanner-patron-face" src={patron.src} alt={patron.name} title={patron.line} />}</div>
      {inspecting && modifierPreview ? <div class="scanner-target-icon scanner-modifier-preview" aria-label={`${modifierPreview.name} icon preview`}>{modifierPreview.partPreview ? <span class="scanner-pinball-part-preview" style={{ color: modifierPreview.partPreview.color, transform: `rotate(${modifierPreview.partPreview.rotationDeg}deg) scale(${modifierPreview.partPreview.flipX ? -1 : 1},${modifierPreview.partPreview.flipY ? -1 : 1})` }}>{modifierPreview.partPreview.icon}</span> : modifierPreview.iconSrc ? <img src={modifierPreview.iconSrc} alt={modifierPreview.name} /> : <span>{modifierPreview.name.match(/^\p{Extended_Pictographic}(?:\uFE0F)?/u)?.[0] ?? '◉'}</span>}</div> : patron && unitIndex === 1 && status !== 'ACTIVE' ? <PatronSays patron={patron} idle /> : scannerDisabled && !rescued ? <div class="scanner-target-icon" aria-label="Scanner disabled"><span>SCANNER OFFLINE</span></div> : blank && !rescued ? <div class="scanner-target-icon" aria-label="Scanner blank"><span>—</span></div> : directionalOnly && !rescued ? null : emojiOnly && !rescued ? <div class="scanner-target-icon" style={targetStyle} aria-label={scannerEmoji ? `Scanner emoji: ${scannerEmoji.annotation}` : 'Scanner emoji hidden'}>
        {scannerVisible && scannerEmoji ? <img class="scanner-clue-emoji" src={clueIcon} alt={scannerEmoji.annotation} /> : <span>—</span>}
      </div> : blindspotMode && !rescued ? <div class="scanner-blindspot-clues" aria-label="Converted category clues">{blindspotClues.map(({ slot, emoji, masked }) => <span class={`chip scanner-blindspot-clue${masked ? ' masked' : ''}`} key={slot}>{slot} <b>{masked || !scannerVisible ? '—' : <img src={assetRegistry.resolve(emojiAssetId(emoji.hexcode))?.src} alt={emoji.annotation} />}</b></span>)}</div> : taxonomyMode || rescued ? scrambledFrequencies ? <div class="scanner-chips scrambled-frequency-chips">{scrambledTags.map(slot => <span class="chip" key={slot}>{slot} <b>{slot === 'MAIN' ? main : slot === 'SUB' ? sub : colorGroups.length ? colorGroups[0]!.map(one => one ?? '—').join(' · ') : '—'}</b></span>)}</div> : <>
        <div class="scanner-chips">
          <span class="chip">MAIN <b>{main}</b></span>
          <span class="chip">SUB <b>{sub}</b></span>
        </div>
        <div class="scanner-colors" aria-label="Target colors">
          {colorGroups.length ? colorGroups[0].map((color, index) => color === null ? <span class="color-chip color-hidden" key={`hidden-${index}`} aria-label="Hidden color">?</span> : <span class={`color-chip color-${color.toLowerCase().replace(/[^a-z]+/g, '-')}`} key={color}>{color}</span>) : <span class="color-empty">COLOR —</span>}
        </div>
      </> : <div class="scanner-target-icon" style={targetStyle} aria-label={target ? `Target emoji: ${target.emoji.annotation}` : 'No target'}>
        {(visible || afterimage) && target && targetIcons[0] ? <img src={targetIcons[0]} alt={target.emoji.annotation} onError={() => setTargetIcons([undefined])} /> : <span>—</span>}
      </div>}
      {!scannerDisabled && !blank && direction && <div class="scanner-direction" aria-label={`Target is on the ${direction.toLowerCase()} side`}>{direction === 'LEFT' ? '← LEFT SIDE' : 'RIGHT SIDE →'}</div>}
      {!scannerDisabled && !blank && !directionalOnly && !emojiOnly && scannerVisible && scannerEmoji && <div class="scanner-clue-icon" style={targetStyle} aria-label={`Cluster clue: ${scannerEmoji.annotation}`}><img src={clueIcon} alt={scannerEmoji.annotation} /></div>}
      {kept.map(item => <p class="scanner-kept" key={item.label}>{item.label} <b>{item.text}</b></p>)}
      {!scannerDisabled && <div class="scanner-timer"><span>{timerLabel}</span><strong class={urgent ? 'urgent' : undefined}>{status === 'ACTIVE' ? formatTargetWindow(remainingMs) : '—'}</strong>{status === 'ACTIVE' && Number.isFinite(remainingMs) && <i class={urgent ? 'urgent' : undefined} style={{ width: `${windowLeft * 100}%` }} />}</div>}
      {modifierPreview && <div class="scanner-modifier-description" role="status" aria-live="polite">{previewPinned && <button type="button" class="scanner-unpin" aria-label={`Close ${modifierPreview.name}`} onClick={onUnpin}>×</button>}<strong>{modifierPreview.name}</strong><p>{modifierPreview.description}</p>{modifierPreview.componentSynergies?.map((entry, index) => <p class="scanner-synergy-entry" key={`component-synergy-${index}`}>{entry}</p>)}</div>}
      {patron && unitIndex === 1 && status === 'ACTIVE' && !modifierPreview && !clues && <PatronSays patron={patron} />}
      {unitIndex === 1 && <details class="scanner-synergy-reveals"><summary>SYNERGY COMPONENTS</summary><div>{formatAllSynergies(ownedModifierIds).map((entry, index) => <p key={`synergy-${index}`}>{entry}</p>)}</div></details>}
      {!scannerDisabled && blights.length > 0 && <div class="scanner-blights" aria-label="Active Blights">{formatBlights(blights, temporaryBlightIds).split(', ').map((label, index) => <span key={`${label}-${index}`}>{label}</span>)}</div>}
    </aside>
  );
}
