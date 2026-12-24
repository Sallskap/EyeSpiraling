import { useState } from 'preact/hooks';
import { activateTitleAction } from './titleScreen';
import './randallsPinballDungeons.css';

const MENU_ITEMS = ['Play', 'Settings', 'Skill Tree', 'EyeSpiraling!', 'Exit'] as const;

export function RandallsPinballDungeons({ onBack }: { onBack: () => void }) {
  const [exitMessage, setExitMessage] = useState('');
  const exit = () => {
    try {
      if (activateTitleAction('exit', () => window.close()) === 'CLOSE_BLOCKED') {
        setExitMessage('This tab cannot be closed by the game. You can close it from your browser.');
      }
    } catch {
      setExitMessage('This tab cannot be closed by the game. You can close it from your browser.');
    }
  };

  return <main class="randall-dungeons-screen" aria-label="Randall's Pinball Dungeons">
    <div class="randall-dungeons-background" aria-hidden="true" />
    <div class="randall-dungeons-middleground" aria-hidden="true">
      <div class="dungeon-launcher" aria-label="Pinball launcher extending above the viewport">
        <div class="dungeon-launcher-rail" />
        <img class="dungeon-launcher-ball" src="/assets/openmoji/1F914.svg" alt="Stroking-chin pinball, U+1F914" />
      </div>
    </div>
    <div class="randall-dungeons-foreground">
      <div class="randall-dungeons-title"><small>RANDALL'S</small><h1>PINBALL DUNGEONS</h1></div>
      <nav class="randall-dungeons-menu" aria-label="Randall's Pinball Dungeons menu">
        {MENU_ITEMS.map(label => <button type="button" key={label} onClick={label === 'EyeSpiraling!' ? onBack : label === 'Exit' ? exit : undefined}>{label}</button>)}
      </nav>
      {exitMessage && <p class="title-exit-message" role="status">{exitMessage}</p>}
    </div>
    <div class="randall-pixelation-overlay" aria-hidden="true" />
  </main>;
}
