import { useEffect, useState } from 'preact/hooks';
import { activateTitleAction, titleArtOpacity, titleMenuOpacity, TITLE_MENU_ACTIONS, TITLE_MENU_ITEMS } from './titleScreen';
import './titleScreen.css';

export function TitleScreen({ onPlay }: { onPlay: () => void }) {
  const [elapsed, setElapsed] = useState(0);
  const [exitMessage, setExitMessage] = useState('');
  useEffect(() => {
    const started = performance.now();
    const timer = window.setInterval(() => setElapsed(performance.now() - started), 10);
    return () => window.clearInterval(timer);
  }, []);
  const handle = (index: number) => {
    const action = TITLE_MENU_ACTIONS[index]!;
    if (action === 'play') { onPlay(); return; }
    if (action === 'exit') {
      try {
        const result = activateTitleAction(action, () => window.close());
        if (result === 'CLOSE_BLOCKED') setExitMessage('This tab cannot be closed by the game. You can close it from your browser.');
      } catch {
        setExitMessage('This tab cannot be closed by the game. You can close it from your browser.');
      }
    }
  };
  return <section class="title-screen" aria-label="EyeSpiraling title screen">
    <div class="title-background-placeholder" aria-hidden="true" />
    <div class="title-screen-stack">
      <div class="title-art-placeholder" style={{ opacity: titleArtOpacity(elapsed) }} aria-label="Title art placeholder"><span>EyeSpiraling</span><small> TITLE ART · REPLACEABLE IMAGE SLOT</small></div>
      <nav class="title-menu" aria-label="Main menu">{TITLE_MENU_ITEMS.map((label, index) => <button type="button" key={label} class={index === 2 ? 'title-menu-upcoming' : ''} style={{ opacity: titleMenuOpacity(elapsed, index) }} onClick={() => handle(index)} disabled={(index === 0 && titleMenuOpacity(elapsed, index) < 1) || index === 1 || index === 2} aria-disabled={index === 2 ? 'true' : undefined}>{label}</button>)}</nav>
      {exitMessage && <p class="title-exit-message" role="status">{exitMessage}</p>}
    </div>
  </section>;
}
