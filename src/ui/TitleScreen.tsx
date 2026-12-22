import { useEffect, useRef, useState } from 'preact/hooks';
import { activateTitleAction, titleArtOpacity, titleBackgroundClickSkipsTransition, titleMenuOpacity, TITLE_MENU_ACTIONS, TITLE_MENU_ITEMS, TITLE_TRANSITION_COMPLETE_MS } from './titleScreen';
import './titleScreen.css';

export function TitleScreen({ onPlay, onOpenRandall, onSkip }: { onPlay: () => void; onOpenRandall: () => void; onSkip?: () => void }) {
  const [elapsed, setElapsed] = useState(0);
  const [exitMessage, setExitMessage] = useState('');
  const timerRef = useRef<number | null>(null);
  const skippedRef = useRef(false);
  useEffect(() => {
    const started = performance.now();
    timerRef.current = window.setInterval(() => setElapsed(performance.now() - started), 10);
    return () => { if (timerRef.current !== null) window.clearInterval(timerRef.current); };
  }, []);
  const skipTransition = (event: MouseEvent) => {
    const target = event.target as Element | null;
    if (!titleBackgroundClickSkipsTransition(!!target?.closest('button'))) return;
    if (skippedRef.current || elapsed >= TITLE_TRANSITION_COMPLETE_MS) return;
    skippedRef.current = true;
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    setElapsed(TITLE_TRANSITION_COMPLETE_MS);
    onSkip?.();
  };
  const handle = (index: number) => {
    const action = TITLE_MENU_ACTIONS[index]!;
    if (action === 'play') { onPlay(); return; }
    if (action === 'randall') { onOpenRandall(); return; }
    if (action === 'exit') {
      try {
        const result = activateTitleAction(action, () => window.close());
        if (result === 'CLOSE_BLOCKED') setExitMessage('This tab cannot be closed by the game. You can close it from your browser.');
      } catch {
        setExitMessage('This tab cannot be closed by the game. You can close it from your browser.');
      }
    }
  };
  return <section class="title-screen" aria-label="EyeSpiraling title screen" onClick={skipTransition}>
    <div class="title-background-placeholder" aria-hidden="true" />
    <div class="title-screen-stack">
      <div class="title-art-placeholder" style={{ opacity: titleArtOpacity(elapsed) }} aria-label="Title art placeholder"><span>EyeSpiraling</span><small> TITLE ART · REPLACEABLE IMAGE SLOT</small></div>
      <nav class="title-menu" aria-label="Main menu">{TITLE_MENU_ITEMS.map((label, index) => <button type="button" key={label} class={index === 2 ? 'title-menu-upcoming' : ''} style={{ opacity: titleMenuOpacity(elapsed, index) }} onClick={() => handle(index)} disabled={(index === 0 && titleMenuOpacity(elapsed, index) < 1) || index === 1 || index === 2} aria-disabled={index === 2 ? 'true' : undefined}>{label}</button>)}</nav>
      {exitMessage && <p class="title-exit-message" role="status">{exitMessage}</p>}
    </div>
  </section>;
}
