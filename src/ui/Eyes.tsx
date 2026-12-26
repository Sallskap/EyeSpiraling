import { useEffect, useRef, useState } from 'preact/hooks';
import { EYES_OPEN, EyeDirector, LID_MS, lidPaths, type EyeArea, type EyeView } from '../story/eyes';
import { BLANK_STAGE, panelText } from '../story/cutscenes';
import { portraitSrc } from '../story/patronLines';
import './story.css';

/** The one pair of eyes the whole game looks through. */
export function useEyes(): { readonly eyes: EyeDirector; readonly view: EyeView } {
  const [view, setView] = useState<EyeView>(EYES_OPEN), ref = useRef<EyeDirector | null>(null);
  const eyes = ref.current ??= new EyeDirector(setView);
  useEffect(() => () => eyes.dispose(), []);
  return { eyes, view };
}

function EyeLids({ shut }: { shut: boolean }) {
  const root = useRef<SVGSVGElement>(null), open = useRef(1);
  useEffect(() => {
    const svg = root.current, from = open.current, to = shut ? 0 : 1, started = performance.now();
    if (!svg) return;
    // Lids sweeping over the whole screen are a lot of movement: with reduced motion the dark only fades in and out.
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, parts = svg.querySelectorAll('path');
    let frame = 0;
    const draw = (now: number) => {
      const t = Math.min(1, Math.max(0, now - started) / LID_MS), eased = shut ? t * t * (3 - 2 * t) : 1 - (1 - t) ** 3;
      open.current = from + (to - from) * eased;
      const lids = lidPaths(still ? 0 : open.current);
      parts[0]?.setAttribute('d', lids.upper); parts[1]?.setAttribute('d', lids.lower);
      svg.style.opacity = still ? String(1 - open.current) : '1';
      if (t < 1) frame = requestAnimationFrame(draw);
    };
    draw(started);
    return () => cancelAnimationFrame(frame);
  }, [shut]);
  return <svg ref={root} class="eye-lids" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path /><path /></svg>;
}

function CutsceneView({ view, name, onNext }: { view: EyeView; name: string | null; onNext: () => void }) {
  const button = useRef<HTMLButtonElement>(null), panel = view.scene!.panels[view.panel]!;
  useEffect(() => { if (view.area === 'chamber') button.current?.closest('.field-frame')?.scrollIntoView({ block: 'nearest' }); button.current?.focus({ preventScroll: true }); }, [view.panel]);
  const last = view.panel + 1 === view.scene!.panels.length;
  return <section class="cutscene" role="dialog" aria-modal="true" aria-label="Cutscene" data-scene={view.scene!.id}>
    <img class="cutscene-art" src={panel.art ?? BLANK_STAGE} alt="" />
    {!panel.art && panel.cast && <div key={view.panel} class={`cutscene-cast ${panel.act ?? 'gather'}`} data-few={panel.cast.length <= 5 || undefined} aria-hidden="true">{panel.cast.map((icon, index) => <img key={index} src={`/assets/openmoji/${icon}.svg`} alt="" style={{ '--i': index }} />)}</div>}
    {!panel.art && !panel.cast && panel.portrait && <img class="cutscene-portrait" src={portraitSrc(panel.portrait)} alt="" />}
    <div class="cutscene-words" aria-live="polite">
      {panel.speaker && <b>{panel.speaker}</b>}
      <p>{panelText(panel, name)}</p>
      <button ref={button} type="button" onClick={event => { event.stopPropagation(); onNext(); }}>{last ? 'CONTINUE' : 'NEXT'} <span aria-hidden="true">▸</span></button>
    </div>
  </section>;
}

/** What the eyes show in one area: the ritual chamber, or everything. */
export function EyesLayer({ area, view, eyes, name }: { area: EyeArea; view: EyeView; eyes: EyeDirector; name: string | null }) {
  if (!view.busy || view.area !== area) return null;
  return <div class={`eyes-layer eyes-${area}`}>
    {/* Away from the chamber the cutscene still plays in one. */}
    {view.scene && (area === 'chamber' ? <CutsceneView view={view} name={name} onNext={() => eyes.next()} /> : <div class="cutscene-chamber"><span>RITUAL CHAMBER <i>·</i> SECTOR 01</span><div><CutsceneView view={view} name={name} onNext={() => eyes.next()} /></div></div>)}
    <EyeLids shut={view.shut} />
  </div>;
}
/** Takes every click while the eyes are busy. One anywhere moves a cutscene on. */
export function EyesShield({ view, eyes }: { view: EyeView; eyes: EyeDirector }) {
  return view.busy ? <div class="eyes-shield" data-modal="true" onClick={() => eyes.next()} /> : null;
}
