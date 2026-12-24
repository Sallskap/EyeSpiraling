import { useEffect, useState } from 'preact/hooks';
import { activateTitleAction } from './titleScreen';
import './randallsPinballDungeons.css';
import { RpdGame } from '../rpd/ui/RpdGame';
import { banner, look, spriteImage } from '../rpd/ui/pixel';
import { loadProfile } from '../rpd/game/skills';

const MENU_ITEMS = ['Play', 'Settings', 'Skill Tree', 'EyeSpiraling!', 'Exit'] as const;

/** Page text drawn with the game's own letters. Screen readers still get the words. */
function Words({ text, rows }: { text: string; rows: string }) {
  const art = banner(text, '#eed29b', '#6b4a1f');
  return <img class="rpd-words" alt={text} src={art.toDataURL()} style={{ height: rows, aspectRatio: `${art.width}/${art.height}` }} />;
}

export function RandallsPinballDungeons({ onBack }: { onBack: () => void }) {
  const [exitMessage, setExitMessage] = useState('');
  const [screen, setScreen] = useState<'play' | 'skills' | 'settings' | undefined>();
  look.mode = loadProfile().look ?? 'pixel';
  const pixel = look.mode === 'pixel', say = (text: string, rows: string) => pixel ? <Words text={text} rows={rows} /> : text;
  const exit = () => {
    try {
      if (activateTitleAction('exit', () => window.close()) === 'CLOSE_BLOCKED') {
        setExitMessage('This tab cannot be closed by the game. You can close it from your browser.');
      }
    } catch {
      setExitMessage('This tab cannot be closed by the game. You can close it from your browser.');
    }
  };

  // No browser menu and no drag-highlighting anywhere in the game.
  const block = (event: Event) => event.preventDefault();
  // Caught on the window, before anything else, so no part of the page can let the menu through while RPD is open.
  useEffect(() => {
    const rightButton = (event: MouseEvent) => { if (event.button === 2) event.preventDefault(); };
    const menu = (event: Event) => { event.preventDefault(); event.stopPropagation(); };
    // Escape belongs to RPD while it is open; the game behind must not open its own menu.
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') event.stopPropagation(); };
    window.addEventListener('keydown', escape, true); window.addEventListener('keyup', escape, true);
    window.addEventListener('contextmenu', menu, true);
    for (const type of ['mousedown', 'mouseup', 'auxclick'] as const) window.addEventListener(type, rightButton, true);
    // The page behind must not scroll or show its own scrollbar.
    const root = document.documentElement, was = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', escape, true); window.removeEventListener('keyup', escape, true); window.removeEventListener('contextmenu', menu, true); for (const type of ['mousedown', 'mouseup', 'auxclick'] as const) window.removeEventListener(type, rightButton, true); root.style.overflow = was; };
  }, []);

  return <main class={`randall-dungeons-screen${pixel ? ' pixel-art' : ''}`} aria-label="Randall's Pinball Dungeons" onContextMenu={block} onDragStart={block}>
    <svg class="randall-mosaic-filter" aria-hidden="true" width="0" height="0">
      <filter id="rpd-mosaic" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
        {/* Sample one pixel in each 2x2 block, then copy it over the other three. */}
        <feFlood x="0" y="0" width="1" height="1" /><feComposite width="2" height="2" /><feTile result="grid" />
        <feComposite in="SourceGraphic" in2="grid" operator="in" result="dot" />
        <feOffset in="dot" dx="1" dy="0" result="right" /><feOffset in="dot" dx="0" dy="1" result="below" /><feOffset in="dot" dx="1" dy="1" result="corner" />
        <feMerge><feMergeNode in="dot" /><feMergeNode in="right" /><feMergeNode in="below" /><feMergeNode in="corner" /></feMerge>
      </filter>
    </svg>
    <div class="randall-dungeons-background" aria-hidden="true" />
    <div class="randall-dungeons-middleground" aria-hidden="true">
      <div class="dungeon-launcher" aria-label="Pinball launcher extending above the viewport">
        <div class="dungeon-launcher-rail" />
        <img class="dungeon-launcher-ball" src="/assets/openmoji/1F914.svg" alt="Stroking-chin pinball, U+1F914" onLoad={event => spriteImage(event.currentTarget, '1F914', 22)} />
      </div>
    </div>
    <div class="randall-dungeons-foreground">
      <div class="randall-dungeons-title"><small>{say("RANDALL'S", '4.5vh')}</small><h1>{say('PINBALL DUNGEONS', '9vh')}</h1></div>
      <nav class="randall-dungeons-menu" aria-label="Randall's Pinball Dungeons menu">
        {MENU_ITEMS.map(label => <button type="button" key={label} onClick={label === 'EyeSpiraling!' ? onBack : label === 'Exit' ? exit : label === 'Play' ? () => setScreen('play') : label === 'Settings' ? () => setScreen('settings') : () => setScreen('skills')}>{say(label, '3.4vh')}</button>)}
      </nav>
      {exitMessage && <p class="title-exit-message" role="status">{exitMessage}</p>}
    </div>
    {screen && <RpdGame screen={screen} onQuit={() => setScreen(undefined)} />}
    <div class="randall-pixelation-overlay" aria-hidden="true" />
  </main>;
}
