import type { SinView } from '../events/SinRules';
import { useEffect, useRef } from 'preact/hooks';
import { assetRegistry, emojiAssetId } from '../assets/AssetRegistry';
import { openMojiLineArtSvg } from '../assets/openmoji_variant';
import { unlockSliderPositions, type CoralLineSnapshot, type FieldEntity, type UnlockDirection } from '../core/RoundEngine';
import type { ActiveModeComposition, YarnballSnapshot } from '../modifiers/ModifierRuntime';
import { modeCompositionHas } from '../modifiers/ModifierRuntime';
import { coralChainPoint, isPointOnCoralLine } from '../mechanics/CthulhuRules';
import type { BossView } from '../mechanics/BossRules';
import { drawFieldBackdrop, type FieldTheme } from './fieldBackdrop';
import { drawBossEntity, drawBossField } from './bossFieldDraw';

type ActiveRegion = { readonly axis: 'vertical' | 'horizontal' | 'quadrant'; readonly index: number };

export interface RitualCanvasProps {
  readonly theme?: FieldTheme;
  readonly modeComposition?: ActiveModeComposition;
  readonly entities: readonly FieldEntity[];
  readonly synergyIds?: readonly string[];
  readonly bossPatternIndex?: number;
  readonly bossCycleIds?: readonly string[];
  readonly viewportFlipped?: boolean;
  /** Both ends of a click: pushing down, and letting go after `heldMs`. */
  readonly onFieldClick: (x: number, y: number, end: 'down' | 'up', heldMs: number) => void;
  readonly onPointerMove?: (x: number, y: number, pointerType?: string) => void;
  readonly onPointerLeave?: (pointerType?: string) => void;
  readonly boss?: BossView;
  readonly sins?: SinView;
  readonly onCoralClick?: (x: number, y: number) => void;
  readonly showCoralLines: boolean;
  readonly coralLine?: CoralLineSnapshot | null;
  readonly cornerTendrilProgress?: number | null;
  readonly cornerTendrilTelegraph?: boolean;
  readonly onFieldResize: (width: number, height: number) => void;
  readonly splitField: boolean;
  readonly quadrantSplit?: boolean;
  readonly quadrantLock?: boolean;
  readonly activeRegion?: ActiveRegion | null;
  readonly monochrome: boolean;
  readonly background: { readonly color: string; readonly light: boolean };
  readonly yarnball?: YarnballSnapshot;
  readonly prideFlag?: { readonly x: number; readonly y: number; readonly size: number; readonly angle: number };
  readonly cursorLocked?: boolean;
  readonly cursorMatters?: boolean;
  readonly fingerMark?: { readonly x: number; readonly y: number; readonly danger: boolean } | null;
  readonly laserX?: number | null;
  readonly laserTelegraphing?: boolean;
  readonly laserBurn?: number;
  readonly scorches?: readonly { readonly x: number; readonly y: number; readonly radius: number; readonly left: number }[];
  readonly laserHalf?: 'UPPER' | 'LOWER';
  readonly coralReachPx?: number;
  readonly unlockDirection?: UnlockDirection | null;
  readonly unlockProgress?: number;
  readonly unlockHandleRadiusPx?: number;
  readonly canvasBlur?: number;
  readonly omniscientStacks?: number;
  readonly comboWhiteoutMs?: number;
  readonly onPointerDown?: (x: number, y: number) => boolean | void;
  readonly onPointerUp?: (x: number, y: number) => boolean;
}

export function targetHighlightRegions(entities: readonly FieldEntity[], quadrantSplit: boolean, width: number, height: number): readonly { axis: 'half' | 'quadrant'; index: number }[] {
  const regions = new Map<string, { axis: 'half' | 'quadrant'; index: number }>();
  for (const entity of entities) {
    if (entity.role !== 'TARGET') continue;
    const region = quadrantSplit
      ? { axis: 'quadrant' as const, index: (entity.x >= width / 2 ? 1 : 0) + (entity.y >= height / 2 ? 2 : 0) }
      : { axis: 'half' as const, index: entity.side === 'RIGHT' || entity.side === undefined && entity.x >= width / 2 ? 1 : 0 };
    regions.set(`${region.axis}-${region.index}`, region);
  }
  return [...regions.values()];
}

export function omniscientLabelValues(emoji: { readonly primaryCategories: readonly string[]; readonly subCategories: readonly string[]; readonly colorCategories: readonly string[] }, stacks: number): string[] {
  const tiers = [emoji.primaryCategories[0], emoji.subCategories[0], emoji.colorCategories[0]];
  return tiers.slice(0, Math.min(3, Math.max(0, Math.floor(stacks)))).filter(Boolean) as string[];
}

export interface OmniscientLabelLayout { readonly text: string; readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly fontSize: number; }
export function omniscientLabelLayout(labels: readonly string[], x: number, y: number, size: number, canvasWidth: number, canvasHeight: number): OmniscientLabelLayout | null {
  if (!labels.length) return null;
  const safeSize = Number.isFinite(size) ? Math.max(12, size) : 12;
  const width = Math.min(Math.max(24, safeSize * 1.8), Math.max(1, canvasWidth));
  const height = Math.min(18, Math.max(12, safeSize * .38));
  const safeCanvasHeight = Math.max(1, canvasHeight);
  return {
    text: labels.join(' · '),
    x: Math.max(width / 2, Math.min(Math.max(width / 2, canvasWidth - width / 2), x)),
    y: Math.max(height / 2, Math.min(Math.max(height / 2, safeCanvasHeight - height / 2), y)),
    width,
    height,
    fontSize: Math.max(7, Math.min(9, safeSize * .22)),
  };
}

export function drawOmniscientLabelOverlay(context: CanvasRenderingContext2D, labels: readonly string[], x: number, y: number, size: number, canvasWidth: number, canvasHeight: number): OmniscientLabelLayout | null {
  const layout = omniscientLabelLayout(labels, x, y, size, canvasWidth, canvasHeight);
  if (!layout) return null;
  context.save();
  context.globalAlpha = 1;
  context.fillStyle = 'rgba(3, 7, 18, .68)';
  context.beginPath();
  context.roundRect(layout.x - layout.width / 2, layout.y - layout.height / 2, layout.width, layout.height, layout.height / 2);
  context.fill();
  context.font = `700 ${layout.fontSize}px ui-monospace, monospace`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineWidth = 2;
  context.strokeStyle = 'rgba(0, 0, 0, .9)';
  context.fillStyle = '#fff';
  context.strokeText(layout.text, layout.x, layout.y, layout.width - 6);
  context.fillText(layout.text, layout.x, layout.y, layout.width - 6);
  context.restore();
  return layout;
}

/** `canvasBlur` is a 0.1-per-stack fraction of a 10px reference blur. */
export function lineNoiseBlurPixels(canvasBlur: number): number {
  return (Number.isFinite(canvasBlur) ? Math.max(0, canvasBlur) : 0) * 10;
}

export function pleaseHoldRingProgress(hold?: FieldEntity['holdProgress']): number | null {
  if (!hold || hold.requiredMs <= 0 || !Number.isFinite(hold.requiredMs) || !Number.isFinite(hold.elapsedMs)
    || !hold.active && hold.elapsedMs <= 0 && !hold.always) return null;
  return Math.max(0, Math.min(1, 1 - hold.elapsedMs / hold.requiredMs));
}

const imageCache = new Map<string, HTMLImageElement>();
const pendingImages = new Set<string>();
const failedImages = new Set<string>();

function distanceToLineSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax; const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

function drawMissingSprite(context: CanvasRenderingContext2D, entity: FieldEntity): void {
  const size = entity.size * entity.visualScale;
  context.save();
  context.globalAlpha = entity.opacity ?? 1;
  context.fillStyle = 'rgba(69, 10, 10, .9)';
  context.fillRect(entity.x - size / 2, entity.y - size / 2, size, size);
  context.strokeStyle = '#f87171';
  context.lineWidth = 2;
  context.strokeRect(entity.x - size / 2, entity.y - size / 2, size, size);
  context.fillStyle = '#fee2e2';
  context.font = `bold ${Math.max(12, size * .45)}px ui-monospace, monospace`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('?', entity.x, entity.y);
  context.restore();
}

/** The Firstborn's crown. */
function drawCrown(context: CanvasRenderingContext2D, x: number, y: number, width: number): void {
  const w = width / 2, h = width * .62;
  context.save(); context.fillStyle = '#facc15'; context.strokeStyle = '#3b2503'; context.lineWidth = 1.5; context.shadowColor = '#facc15'; context.shadowBlur = 10;
  context.beginPath(); context.moveTo(x - w, y + h / 2); context.lineTo(x - w, y - h / 2); context.lineTo(x - w / 2, y); context.lineTo(x, y - h * .7); context.lineTo(x + w / 2, y); context.lineTo(x + w, y - h / 2); context.lineTo(x + w, y + h / 2); context.closePath(); context.fill(); context.shadowBlur = 0; context.stroke(); context.restore();
}
function drawCoralEmojiLine(context: CanvasRenderingContext2D, line: Pick<CoralLineSnapshot, 'x1' | 'y1' | 'x2' | 'y2'>, redraw: () => void): void {
  const source = assetRegistry.resolve(emojiAssetId('1FAB8'))?.src;
  if (!source) return;
  let image = imageCache.get(source);
  if (!image && !pendingImages.has(source)) {
    pendingImages.add(source); image = new Image(); imageCache.set(source, image);
    image.onload = () => { pendingImages.delete(source); redraw(); };
    image.onerror = () => { pendingImages.delete(source); imageCache.delete(source); };
    image.src = source;
  }
  if (!image?.complete || !image.naturalWidth) return;
  const size = 24;
  const distance = Math.hypot(line.x2 - line.x1, line.y2 - line.y1);
  const count = Math.max(1, Math.ceil(distance / (size - 3)));
  for (let index = 0; index <= count; index += 1) {
    const progress = index / count;
    context.drawImage(image, line.x1 + (line.x2 - line.x1) * progress - size / 2, line.y1 + (line.y2 - line.y1) * progress - size / 2, size, size);
  }
}

/** The field's own size. Its box on screen is bigger while the shop has it zoomed, and emojis placed by that box would end up past the edge. */
const fieldBox = (canvas: HTMLCanvasElement) => ({ width: canvas.clientWidth, height: canvas.clientHeight });
/** Where on the field a pointer is, also when the field is zoomed or upside down. */
function fieldPoint(canvas: HTMLCanvasElement, event: { clientX: number; clientY: number }, flipped: boolean): [number, number] {
  const bounds = canvas.getBoundingClientRect(), { width, height } = fieldBox(canvas);
  const x = (event.clientX - bounds.left) / (bounds.width || 1) * width, y = (event.clientY - bounds.top) / (bounds.height || 1) * height;
  return flipped ? [width - x, height - y] : [x, y];
}
export function RitualCanvas({ theme = 'HOMECOMING', modeComposition, entities, synergyIds = [], bossPatternIndex = 0, bossCycleIds = [], viewportFlipped = false, boss, sins, onFieldClick, onPointerMove, onPointerLeave, onPointerDown, onPointerUp, onCoralClick, onFieldResize, splitField, quadrantSplit = false, quadrantLock = false, activeRegion = null, monochrome, background, showCoralLines, coralLine = null, cornerTendrilProgress = null, cornerTendrilTelegraph = false, yarnball, prideFlag, cursorLocked = false, cursorMatters = false, fingerMark = null, laserX = null, laserTelegraphing = false, laserBurn = 0, scorches, laserHalf = 'UPPER', coralReachPx = 12, unlockDirection = null, unlockProgress = 0, unlockHandleRadiusPx = 36, canvasBlur = 0, omniscientStacks = 0, comboWhiteoutMs = 0 }: RitualCanvasProps) {
  const composedSpatial = modeCompositionHas(modeComposition, 'StD');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => { canvasRef.current?.style.setProperty('--line-noise-blur', `${lineNoiseBlurPixels(canvasBlur)}px`); }, [canvasBlur]);
  const entitiesRef = useRef(entities);
  const bossViewRef = useRef(boss);
  bossViewRef.current = boss;
  const sinsRef = useRef(sins);
  sinsRef.current = sins;
  const drawRef = useRef<() => void>(() => {});
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const clickRef = useRef(onFieldClick);
  const resizeRef = useRef(onFieldResize);
  const splitRef = useRef(splitField);
  const quadrantRef = useRef(quadrantSplit);
  const quadrantLockRef = useRef(quadrantLock);
  const activeRegionRef = useRef(activeRegion);
  const monochromeRef = useRef(monochrome);
  const backgroundRef = useRef(background);
  const coralLinesRef = useRef(showCoralLines);
  const coralLineRef = useRef(coralLine);
  const cornerTendrilProgressRef = useRef(cornerTendrilProgress);
  const cornerTendrilTelegraphRef = useRef(cornerTendrilTelegraph);
  const yarnballRef = useRef(yarnball);
  const prideFlagRef = useRef(prideFlag);
  const cursorLockedRef = useRef(cursorLocked), fingerRef = useRef(fingerMark), pressRef = useRef<{ x: number; y: number; at: number; slid: boolean; grabbed: boolean } | null>(null);
  const laserXRef = useRef(laserX);
  const laserTelegraphRef = useRef(laserTelegraphing);
  const laserHalfRef = useRef(laserHalf), laserBurnRef = useRef(laserBurn), scorchRef = useRef(scorches), calm = useRef(!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  laserHalfRef.current = laserHalf; laserBurnRef.current = laserBurn; scorchRef.current = scorches;
  const coralReachRef = useRef(coralReachPx);
  coralReachRef.current = coralReachPx;
  const unlockDirectionRef = useRef(unlockDirection);
  const unlockProgressRef = useRef(unlockProgress);
  const unlockHandleRadiusRef = useRef(unlockHandleRadiusPx);
  /** The loop below starts once, so what changes during a run has to be read through here. */
  const liveRef = useRef({ synergyIds, bossPatternIndex, omniscientStacks });
  liveRef.current = { synergyIds, bossPatternIndex, omniscientStacks };
  entitiesRef.current = entities;
  clickRef.current = onFieldClick;
  resizeRef.current = onFieldResize;
  splitRef.current = splitField;
  quadrantRef.current = quadrantSplit;
  quadrantLockRef.current = quadrantLock;
  activeRegionRef.current = activeRegion;
  monochromeRef.current = monochrome;
  backgroundRef.current = background;
  coralLinesRef.current = showCoralLines;
  coralLineRef.current = coralLine;
  cornerTendrilProgressRef.current = cornerTendrilProgress;
  cornerTendrilTelegraphRef.current = cornerTendrilTelegraph;
  yarnballRef.current = yarnball;
  prideFlagRef.current = prideFlag;
  laserXRef.current = laserX;
  laserTelegraphRef.current = laserTelegraphing;
  unlockDirectionRef.current = unlockDirection;
  unlockProgressRef.current = unlockProgress;
  unlockHandleRadiusRef.current = unlockHandleRadiusPx;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const squid = new Image();
    const octopus = new Image();

    const draw = () => {
      const bounds = fieldBox(canvas);
      const ratio = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(bounds.width * ratio) || canvas.height !== Math.round(bounds.height * ratio)) {
        canvas.width = Math.round(bounds.width * ratio);
        canvas.height = Math.round(bounds.height * ratio);
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, bounds.width, bounds.height);
      const { color, light } = backgroundRef.current;
      drawFieldBackdrop(context, bounds.width, bounds.height, ratio, { color, light, theme: themeRef.current, pattern: liveRef.current.bossPatternIndex });
      const active = entitiesRef.current;
      for (const { x, y, radius, left } of scorchRef.current ?? []) {
        context.save(); context.translate(x, y);
        const glow = context.createRadialGradient(0, 0, radius * .15, 0, 0, radius); glow.addColorStop(0, '#fff3b0'); glow.addColorStop(.35, '#ff9a1f'); glow.addColorStop(.75, '#c2300c'); glow.addColorStop(1, '#2a0a04');
        context.globalAlpha = .45 + .4 * left; context.fillStyle = glow; context.beginPath();
        const flicker = calm.current ? 0 : performance.now() / 160;
        for (let point = 0; point <= 28; point += 1) { const turn = point / 28 * Math.PI * 2, reach = radius * (.9 + .1 * Math.sin(point * 2.7 + flicker)); context[point ? 'lineTo' : 'moveTo'](Math.cos(turn) * reach, Math.sin(turn) * reach); }
        context.closePath(); context.fill();
        // The ring is exactly as far as it burns, and runs out with it.
        context.globalAlpha = 1; for (const [stroke, width] of [['#1a0502', 5], ['#ffd166', 2.5]] as const) { context.strokeStyle = stroke; context.lineWidth = width; context.beginPath(); context.arc(0, 0, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); context.stroke(); }
        context.restore();
      }
      const yarn = yarnballRef.current;
      if (yarn) {
        context.save(); context.strokeStyle = 'rgba(244, 114, 182, .8)'; context.lineWidth = 2;
        for (const anchor of yarn.anchors) { context.beginPath(); context.moveTo(anchor.x, anchor.y); context.lineTo(yarn.x, yarn.y); context.stroke(); }
        const yarnSrc = assetRegistry.resolve(emojiAssetId('1F9F6'))?.src;
        if (yarnSrc) {
          let yarnImage = imageCache.get(yarnSrc);
          if (!yarnImage && !pendingImages.has(yarnSrc)) {
            pendingImages.add(yarnSrc); yarnImage = new Image(); imageCache.set(yarnSrc, yarnImage);
            yarnImage.onload = () => drawRef.current(); yarnImage.onerror = () => { imageCache.delete(yarnSrc); };
            yarnImage.src = yarnSrc; pendingImages.delete(yarnSrc);
          }
          if (yarnImage?.complete && yarnImage.naturalWidth) context.drawImage(yarnImage, yarn.x - 12, yarn.y - 12, 24, 24);
        }
        context.restore();
      }
      if (active.length === 0) return;
      const tentacled = active.filter((entity) => entity.tentacled);
      const coralHazard = coralLineRef.current;
      if (coralHazard) {
        context.save(); context.globalAlpha = coralHazard.opacity; context.strokeStyle = 'rgba(244, 114, 182, .8)'; context.lineWidth = 4;
        context.beginPath(); context.moveTo(coralHazard.x1, coralHazard.y1); context.lineTo(coralHazard.x2, coralHazard.y2); context.stroke();
        drawCoralEmojiLine(context, coralHazard, () => drawRef.current());
        context.restore();
      }
      if (cornerTendrilProgressRef.current !== null) {
        const progress = cornerTendrilProgressRef.current;
        const sweepX = bounds.width * progress;
        context.save(); if (cornerTendrilTelegraphRef.current) context.globalAlpha = .3; context.strokeStyle = 'rgba(192, 132, 252, .7)'; context.shadowColor = '#c084fc'; context.shadowBlur = 12; context.lineWidth = 5;
        context.beginPath(); context.moveTo(sweepX - 70, 0); context.bezierCurveTo(sweepX + 35, bounds.height * .28, sweepX - 35, bounds.height * .7, sweepX + 70, bounds.height); context.stroke();
        context.restore();
      }
      if (laserXRef.current !== null) {
        // The half it is about to burn glows red first, then brighter behind the beam.
        const topHalf = laserHalfRef.current === 'UPPER';
        context.save(); context.fillStyle = `rgba(255, 30, 56, ${laserTelegraphRef.current ? .13 : .24})`; context.fillRect(0, topHalf ? 0 : bounds.height / 2, bounds.width, bounds.height / 2); context.restore();
        context.save(); if (laserTelegraphRef.current) context.globalAlpha = .3; context.strokeStyle = 'rgba(248, 40, 58, .9)'; context.shadowColor = '#ff263b'; context.shadowBlur = 14; context.lineWidth = 4;
        context.beginPath(); const laserTop = laserHalfRef.current === 'UPPER' ? 0 : bounds.height / 2;
        context.moveTo(laserXRef.current, laserTop); context.lineTo(laserXRef.current, laserTop + bounds.height / 2); context.stroke(); context.restore();
      }
      if (coralLinesRef.current && tentacled.length > 1) {
        context.save();
        context.font = '14px sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        for (let index = 1; index < tentacled.length; index += 1) {
          const from = tentacled[index - 1]!;
          const to = tentacled[index]!;
          const distance = Math.hypot(to.x - from.x, to.y - from.y);
          const count = Math.max(1, Math.floor(distance / 15));
          for (let step = 1; step < count; step += 1) {
            const t = step / count;
            const at = coralChainPoint(from, to, t, bossViewRef.current?.coralWave ?? null);
            context.fillText('🪸', at.x, at.y);
          }
        }
        context.restore();
      }
      const chainGroups = new Map<string, FieldEntity[]>();
      for (const entity of active) if (entity.chainLightningGroup) chainGroups.set(entity.chainLightningGroup, [...(chainGroups.get(entity.chainLightningGroup) ?? []), entity]);
      if (chainGroups.size) {
        const lightningSrc = assetRegistry.resolve(emojiAssetId('26A1'))?.src;
        let lightningImage = lightningSrc ? imageCache.get(lightningSrc) : undefined;
        if (lightningSrc && !lightningImage && !pendingImages.has(lightningSrc)) {
          pendingImages.add(lightningSrc); lightningImage = new Image(); imageCache.set(lightningSrc, lightningImage);
          lightningImage.onload = () => drawRef.current(); lightningImage.onerror = () => { imageCache.delete(lightningSrc); };
          lightningImage.src = lightningSrc; pendingImages.delete(lightningSrc);
        }
        context.save(); context.strokeStyle = 'rgba(96, 165, 250, .9)'; context.shadowColor = '#60a5fa'; context.shadowBlur = 12; context.lineWidth = 3;
        for (const targets of chainGroups.values()) {
          const ordered = [...targets].sort((a, b) => a.x - b.x || a.y - b.y);
          for (let index = 1; index < ordered.length; index += 1) {
            const from = ordered[index - 1]!; const to = ordered[index]!;
            const dx = to.x - from.x; const dy = to.y - from.y; const distance = Math.hypot(dx, dy);
            context.beginPath(); context.moveTo(from.x, from.y); context.lineTo(to.x, to.y); context.stroke();
            if (lightningImage?.complete && lightningImage.naturalWidth) {
              context.save(); context.translate((from.x + to.x) / 2, (from.y + to.y) / 2); context.rotate(Math.atan2(dy, dx));
              context.drawImage(lightningImage, -distance / 2, -13, distance, 26); context.restore();
            }
          }
        }
        context.restore();
      }
      for (const entity of active) {
        if (entity.modifierMarker === 'SPOTOUT_ARROW' || entity.modifierMarker === 'POINTOUT_ARROW') {
          const tx = entity.arrowTargetX ?? entity.x;
          const ty = entity.arrowTargetY ?? entity.y;
          const angle = Math.atan2(ty - entity.y, tx - entity.x);
          const color = entity.modifierMarker === 'POINTOUT_ARROW' ? '#fb7185' : '#fbbf24';
          context.save();
          context.globalAlpha = entity.opacity ?? 1;
          context.strokeStyle = color; context.fillStyle = color; context.lineWidth = 3;
          context.beginPath(); context.moveTo(entity.x, entity.y); context.lineTo(tx, ty); context.stroke();
          context.translate(tx, ty); context.rotate(angle);
          context.beginPath(); context.moveTo(0, 0); context.lineTo(-12, -7); context.lineTo(-12, 7); context.closePath(); context.fill();
          if (entity.modifierMarker === 'POINTOUT_ARROW') {
            context.setTransform(ratio, 0, 0, ratio, 0, 0);
            context.fillStyle = '#fff1f2'; context.font = 'bold 11px ui-monospace, monospace'; context.textAlign = 'center';
            context.fillText(`${Math.ceil((entity.arrowRemainingMs ?? 0) / 1_000)}s`, entity.x, entity.y - 14);
          }
          context.restore();
          continue;
        }
        const definition = assetRegistry.resolve(emojiAssetId(entity.emoji.hexcode));
        const source = definition?.src;
        if (!source) { drawMissingSprite(context, entity); continue; }
        const useLineArt = monochromeRef.current;
        const cacheKey = useLineArt ? `line-art:${source}` : source;
        if (failedImages.has(cacheKey)) { drawMissingSprite(context, entity); continue; }
        const image = imageCache.get(cacheKey);
        if (!image && !pendingImages.has(cacheKey)) {
          pendingImages.add(cacheKey);
          const installImage = (imageSource: string) => {
            const loadedImage = new Image();
            imageCache.set(cacheKey, loadedImage);
            loadedImage.onload = () => drawRef.current();
            loadedImage.onerror = () => { imageCache.delete(cacheKey); pendingImages.delete(cacheKey); failedImages.add(cacheKey); drawRef.current(); };
            loadedImage.src = imageSource;
          };
          if (useLineArt) {
            fetch(source).then((response) => {
              if (!response.ok) throw new Error(`OpenMoji request failed (${response.status})`);
              return response.text();
            }).then((svg) => {
              const variant = openMojiLineArtSvg(svg);
              if (!variant) throw new Error('OpenMoji source has no line-art variant');
              installImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(variant)}`);
              pendingImages.delete(cacheKey);
            }).catch(() => { pendingImages.delete(cacheKey); failedImages.add(cacheKey); drawRef.current(); });
          } else {
            installImage(source);
            pendingImages.delete(cacheKey);
          }
        }
        if (!image || !image.complete || image.naturalWidth === 0) continue;
        const size = entity.size * entity.visualScale;
        context.save();
        context.globalAlpha = entity.opacity ?? 1;
        context.drawImage(image, entity.x - size / 2, entity.y - size / 2, size, size);
        if (entity.highlightUntilMs) {
          context.save(); context.globalAlpha = Math.max(.2, Math.min(1, entity.opacity ?? 1));
          context.strokeStyle = '#fbbf24'; context.shadowColor = '#fbbf24'; context.shadowBlur = 14; context.lineWidth = 3;
          context.beginPath(); context.arc(entity.x, entity.y, size * .62, 0, Math.PI * 2); context.stroke(); context.restore();
        }
        if (entity.warningPulse) {
          context.save();
          context.strokeStyle = entity.warningPulse === 'yellow' ? '#facc15' : '#38bdf8';
          context.lineWidth = Math.max(3, size * .09);
          context.shadowColor = context.strokeStyle;
          context.shadowBlur = 16;
          context.beginPath(); context.arc(entity.x, entity.y, size * .63, 0, Math.PI * 2); context.stroke();
          context.restore();
        }
        if (liveRef.current.omniscientStacks > 0) {
          const labels = omniscientLabelValues(entity.emoji, liveRef.current.omniscientStacks);
          drawOmniscientLabelOverlay(context, labels, entity.x, entity.y, size, bounds.width, bounds.height);
        }
        if (entity.helpingRing) {
          context.save(); context.strokeStyle = 'rgba(192, 132, 252, .45)'; context.lineWidth = 3;
          context.beginPath(); context.arc(entity.x, entity.y, size * 0.62, 0, Math.PI * 2); context.stroke(); context.restore();
        }
        if (entity.frozen) {
          const snowSrc = assetRegistry.resolve(emojiAssetId('2744-FE0F'))?.src;
          if (snowSrc) {
            let snowImage = imageCache.get(snowSrc);
            if (!snowImage && !pendingImages.has(snowSrc)) {
              pendingImages.add(snowSrc); snowImage = new Image(); imageCache.set(snowSrc, snowImage);
              snowImage.onload = () => drawRef.current(); snowImage.onerror = () => { imageCache.delete(snowSrc); };
              snowImage.src = snowSrc; pendingImages.delete(snowSrc);
            }
            if (snowImage?.complete && snowImage.naturalWidth) context.drawImage(snowImage, entity.x - size * .3, entity.y - size * .3, size * .6, size * .6);
          }
        }
        if (entity.bubble) {
          const bubble = context.createRadialGradient(entity.x - size * 0.2, entity.y - size * 0.25, size * 0.05, entity.x, entity.y, size * 0.72);
          const opacity = entity.bubbleOpacity ?? 1;
          bubble.addColorStop(0, `rgba(224, 242, 254, ${.52 * opacity})`);
          bubble.addColorStop(0.42, `rgba(125, 211, 252, ${.12 * opacity})`);
          bubble.addColorStop(1, `rgba(34, 211, 238, ${.03 * opacity})`);
          context.fillStyle = bubble;
          context.strokeStyle = 'rgba(165, 243, 252, .84)';
          context.lineWidth = 2;
          context.beginPath(); context.arc(entity.x, entity.y, size * 0.72, 0, Math.PI * 2); context.fill(); context.stroke();
        }
        const holdRemaining = pleaseHoldRingProgress(entity.holdProgress);
        if (holdRemaining !== null) {
          context.save();
          context.globalAlpha = Math.max(.25, entity.opacity ?? 1);
          context.strokeStyle = '#67e8f9';
          context.shadowColor = '#22d3ee';
          context.shadowBlur = 8;
          context.lineWidth = Math.max(2, size * .045);
          context.lineCap = 'round';
          context.beginPath();
          context.arc(entity.x, entity.y, size * .84, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * holdRemaining);
          context.stroke();
          context.restore();
        }
        if (entity.sin === 'firstborn') drawCrown(context, entity.x, entity.y - size * .62, size * .5);
        if (entity.fx) drawBossEntity(context, entity, size);
        if (entity.tentacled || entity.tentacleTelegraphing) {
          const markerSize = Math.max(18, size * 0.56);
          if (entity.tentacleTelegraphing) context.globalAlpha = .3;
          if (squid.complete && squid.naturalWidth) context.drawImage(squid, entity.x - markerSize / 2, entity.y - markerSize, markerSize, markerSize);
          if (octopus.complete && octopus.naturalWidth) context.drawImage(octopus, entity.x - markerSize / 2, entity.y, markerSize, markerSize);
          context.globalAlpha = entity.opacity ?? 1;
        }
        context.restore();
      }
      for (const link of sinsRef.current?.links ?? []) drawCoralEmojiLine(context, link, () => drawRef.current());
      const smudge = sinsRef.current?.smudge;
      if (smudge) { const haze = context.createRadialGradient(smudge.x, smudge.y, 10, smudge.x, smudge.y, 130); haze.addColorStop(0, 'rgba(250, 204, 21, .6)'); haze.addColorStop(.5, 'rgba(120, 90, 20, .45)'); haze.addColorStop(1, 'rgba(0, 0, 0, 0)'); context.save(); context.fillStyle = haze; context.beginPath(); context.arc(smudge.x, smudge.y, 130, 0, Math.PI * 2); context.fill(); context.restore(); }
      if (bossViewRef.current) drawBossField(context, bossViewRef.current, bounds.width, bounds.height, line => drawCoralEmojiLine(context, line, () => drawRef.current()));
      const flag = prideFlagRef.current;
      if (flag) {
        const src = assetRegistry.resolve(emojiAssetId('1F3F3-FE0F-200D-1F308'))?.src;
        if (src) {
          let image = imageCache.get(src);
          if (!image && !pendingImages.has(src)) {
            pendingImages.add(src); image = new Image(); imageCache.set(src, image);
            image.onload = () => drawRef.current(); image.onerror = () => { imageCache.delete(src); };
            image.src = src; pendingImages.delete(src);
          }
          if (image?.complete && image.naturalWidth) {
            context.save(); context.translate(flag.x, flag.y); context.rotate(flag.angle);
            context.drawImage(image, -flag.size / 2, -flag.size / 2, flag.size, flag.size);
            context.restore();
          }
        }
      }
      const sector = activeRegionRef.current;
      if (sector && liveRef.current.synergyIds.includes('SECTOR_BEACON')) {
        const halfWidth = bounds.width / 2, halfHeight = bounds.height / 2;
        const x = sector.axis === 'horizontal' ? 0 : sector.index % 2 === 0 ? 0 : halfWidth;
        const y = sector.axis === 'vertical' ? 0 : sector.axis === 'horizontal' ? (sector.index === 0 ? 0 : halfHeight) : (sector.index < 2 ? 0 : halfHeight);
        const width = sector.axis === 'horizontal' ? bounds.width : halfWidth;
        const height = sector.axis === 'vertical' ? bounds.height : halfHeight;
        context.save(); context.fillStyle = 'rgba(45, 212, 191, .09)'; context.strokeStyle = 'rgba(45, 212, 191, .6)'; context.lineWidth = 2;
        context.fillRect(x, y, width, height); context.strokeRect(x + 2, y + 2, width - 4, height - 4); context.restore();
      }
      if (quadrantLockRef.current && splitRef.current) {
        context.save();
        context.fillStyle = 'rgba(250, 204, 21, .09)';
        context.strokeStyle = 'rgba(250, 204, 21, .82)';
        context.lineWidth = 3;
        for (const region of targetHighlightRegions(active, quadrantRef.current, bounds.width, bounds.height)) {
          const left = region.axis === 'quadrant' ? region.index % 2 === 0 : region.index === 0;
          const top = region.axis === 'quadrant' ? region.index < 2 : true;
          const rectX = left ? 0 : bounds.width / 2;
          const rectY = region.axis === 'quadrant' && !top ? bounds.height / 2 : 0;
          const rectW = bounds.width / 2;
          const rectH = region.axis === 'quadrant' ? bounds.height / 2 : bounds.height;
          context.fillRect(rectX, rectY, rectW, rectH);
          context.strokeRect(rectX + 2, rectY + 2, rectW - 4, rectH - 4);
        }
        context.restore();
      }
      if (splitRef.current) {
        const middle = bounds.width / 2;
        context.save();
        context.strokeStyle = 'rgba(244, 114, 182, .28)';
        context.lineWidth = 8;
        context.beginPath(); context.moveTo(middle, 0); context.lineTo(middle, bounds.height); context.stroke();
        if (quadrantRef.current) {
          const horizontal = bounds.height / 2;
          context.beginPath(); context.moveTo(0, horizontal); context.lineTo(bounds.width, horizontal); context.stroke();
        }
        context.setLineDash([7, 6]);
        context.strokeStyle = light ? '#69237e' : 'rgba(232, 121, 249, .92)';
        context.lineWidth = 2;
        context.beginPath(); context.moveTo(middle, 0); context.lineTo(middle, bounds.height);
        if (quadrantRef.current) {
          const horizontal = bounds.height / 2;
          context.moveTo(0, horizontal); context.lineTo(bounds.width, horizontal);
        }
        context.stroke();
        context.restore();
      }
      if (laserBurnRef.current > 0) { context.save(); context.fillStyle = `rgba(255, 20, 45, ${(calm.current ? .2 : .4) * laserBurnRef.current})`; context.fillRect(0, 0, bounds.width, bounds.height); context.restore(); }
      const finger = fingerRef.current;
      if (finger) {
        // Wider than a fingertip, so it shows around one.
        const color = finger.danger ? '#ff5468' : light ? '#4c1d95' : '#f5f3ff';
        context.save(); context.setLineDash(cursorLockedRef.current ? [4, 5] : []);
        for (const [stroke, width] of [[light ? 'rgba(255,255,255,.8)' : 'rgba(10,8,14,.8)', 6], [color, 2.5]] as const) { context.strokeStyle = stroke; context.lineWidth = width; context.beginPath(); context.arc(finger.x, finger.y, 27, 0, Math.PI * 2); context.stroke(); }
        context.fillStyle = color; context.beginPath(); context.arc(finger.x, finger.y, 3, 0, Math.PI * 2); context.fill(); context.restore();
      }
      if (cursorLockedRef.current) {
        context.save();
        context.fillStyle = 'rgba(10, 8, 14, .72)';
        context.fillRect(0, bounds.height - 34, bounds.width, 34);
        context.fillStyle = '#fca5a5';
        context.font = '12px ui-monospace, monospace';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(fingerRef.current ? 'TAPS LOCKED' : 'CURSOR LOCKED', bounds.width / 2, bounds.height - 17);
        context.restore();
      }
      if (unlockDirectionRef.current) {
        const direction = unlockDirectionRef.current;
        const horizontal = direction === 'LEFT' || direction === 'RIGHT';
        const { start, handle } = unlockSliderPositions(direction, bounds.width, bounds.height, unlockProgressRef.current);
        context.save();
        context.fillStyle = 'rgba(8, 7, 12, .88)';
        context.fillRect(0, 0, bounds.width, bounds.height);
        context.strokeStyle = 'rgba(192,132,252,.65)'; context.lineWidth = 12; context.lineCap = 'round';
        context.shadowColor = '#c084fc'; context.shadowBlur = 14;
        context.beginPath();
        if (!horizontal) {
          context.moveTo(bounds.width / 2, bounds.height * .2); context.lineTo(bounds.width / 2, bounds.height * .8);
        } else {
          context.moveTo(bounds.width * .2, bounds.height / 2); context.lineTo(bounds.width * .8, bounds.height / 2);
        }
        context.stroke();
        const arrow = ({ LEFT: '←', RIGHT: '→', UP: '↑', DOWN: '↓' } as const)[direction];
        context.shadowBlur = 0;
        context.beginPath(); context.moveTo(start.x, start.y); context.lineTo(handle.x, handle.y);
        context.strokeStyle = 'rgba(34,197,94,.58)'; context.lineWidth = unlockHandleRadiusRef.current * 2; context.lineCap = 'round'; context.stroke();
        context.beginPath(); context.arc(handle.x, handle.y, unlockHandleRadiusRef.current, 0, Math.PI * 2);
        context.fillStyle = '#7e22ce'; context.fill(); context.strokeStyle = '#86efac'; context.lineWidth = 3; context.stroke();
        context.fillStyle = '#fff'; context.font = 'bold 42px ui-monospace, monospace'; context.textAlign = 'center'; context.textBaseline = 'middle';
        context.fillText(arrow, handle.x, handle.y);
        context.font = 'bold 13px ui-monospace, monospace'; context.fillStyle = '#f5d0fe';
        context.fillText('GRAB THE ARROW · SWIPE TO THE FAR END', bounds.width / 2, bounds.height * .88);
        context.restore();
      }
    };
    const safeDraw = () => {
      try { draw(); }
      catch (error) {
        console.error('[EyeSpiraling] Canvas render failed.', error);
        const bounds = canvas.getBoundingClientRect();
        context.save();
        context.fillStyle = 'rgba(69, 10, 10, .9)';
        context.fillRect(8, 8, Math.min(bounds.width - 16, 330), 34);
        context.fillStyle = '#fecaca';
        context.font = '10px ui-monospace, monospace';
        context.textAlign = 'left';
        context.textBaseline = 'middle';
        context.fillText('FIELD RENDER ERROR · SEE CONSOLE', 16, 25);
        context.restore();
      }
    };
    drawRef.current = safeDraw;
    squid.onload = safeDraw; octopus.onload = safeDraw;
    squid.src = assetRegistry.resolve('OPENMOJI_1F991')?.src ?? '/assets/openmoji/1F991.svg';
    octopus.src = assetRegistry.resolve('OPENMOJI_1F419')?.src ?? '/assets/openmoji/1F419.svg';
    const resize = () => {
      const bounds = fieldBox(canvas);
      resizeRef.current(bounds.width, bounds.height);
      safeDraw();
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => {
      squid.onload = null; octopus.onload = null;
      observer.disconnect();
    };
  }, []);

  useEffect(() => { cursorLockedRef.current = cursorLocked; fingerRef.current = fingerMark; laserXRef.current = laserX; laserTelegraphRef.current = laserTelegraphing; unlockDirectionRef.current = unlockDirection; unlockProgressRef.current = unlockProgress; unlockHandleRadiusRef.current = unlockHandleRadiusPx; drawRef.current(); }, [entities, synergyIds.join(','), splitField, quadrantSplit, quadrantLock, activeRegion, monochrome, background.color, background.light, theme, showCoralLines, coralLine, cornerTendrilProgress, cornerTendrilTelegraph, yarnball, prideFlag, cursorLocked, laserX, laserTelegraphing, unlockDirection, unlockProgress, unlockHandleRadiusPx, bossPatternIndex, omniscientStacks]);

  const clickEnd = ([x, y]: [number, number], end: 'down' | 'up', heldMs: number) => {
    const line = coralLineRef.current;
    const activeCoralLine = !!line?.active && distanceToLineSegment(x, y, line.x1, line.y1, line.x2, line.y2) <= coralReachRef.current;
    const hitCoral = activeCoralLine || coralLinesRef.current && isPointOnCoralLine(x, y, entitiesRef.current, coralReachRef.current, bossViewRef.current?.coralWave ?? null);
    // Coral grabs once per click, not once per end of it.
    if (!hitCoral) clickRef.current(x, y, end, heldMs); else if (end === 'down') onCoralClick?.(x, y);
  };

  return (
    <canvas
      ref={canvasRef}
      class="ritual-canvas"
      data-synergies={synergyIds.join(' ')}
      data-mode-composed={modeComposition?.composed ? 'true' : 'false'}
      data-boss-cycles={bossCycleIds.join(' ')}
      data-composed-spatial-layer={composedSpatial ? 'std' : 'inactive'}
      style={{ touchAction: cursorMatters ? 'none' : 'manipulation', cursor: cursorLocked ? 'none' : 'crosshair', filter: comboWhiteoutMs > 0 ? 'brightness(2.4) saturate(.35)' : undefined, transform: viewportFlipped ? 'scale(-1, -1)' : undefined }}
      aria-label="Ritual target field"
      onPointerDown={(event) => {
        const canvas = canvasRef.current;
        if (!canvas || !event.isPrimary) return;
        canvas.setPointerCapture(event.pointerId);
        const point = fieldPoint(canvas, event, viewportFlipped), touch = event.pointerType === 'touch';
        if (touch) onPointerMove?.(...point, 'touch');
        const press = { x: event.clientX, y: event.clientY, at: event.timeStamp, slid: false, grabbed: onPointerDown?.(...point) === true || event.button !== 0 };
        pressRef.current = press;
        // A finger may still turn out to be sliding, so its push only counts once it lifts.
        if (!touch && !press.grabbed) clickEnd(point, 'down', 0);
      }}
      onPointerUp={(event) => {
        const canvas = canvasRef.current, press = pressRef.current;
        if (!canvas || !event.isPrimary) return;
        pressRef.current = null;
        const point = fieldPoint(canvas, event, viewportFlipped), used = onPointerUp?.(...point) ?? false;
        if (!press || used || press.grabbed || press.slid) return;
        if (event.pointerType === 'touch') clickEnd(point, 'down', 0);
        clickEnd(point, 'up', event.timeStamp - press.at);
      }}
      onPointerCancel={() => { pressRef.current = null; }}
      onPointerMove={(event) => {
        const canvas = canvasRef.current;
        if (!canvas || !event.isPrimary) return;
        const press = pressRef.current; if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 14) press.slid = true;
        onPointerMove?.(...fieldPoint(canvas, event, viewportFlipped), event.pointerType);
      }}
      onPointerLeave={(event) => onPointerLeave?.(event.pointerType)}
    />
  );
}
