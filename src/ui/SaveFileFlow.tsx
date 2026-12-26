import { useEffect, useRef, useState } from 'preact/hooks';
import { confirmSaveIdentity, createChallengeSave, createSaveFile, deleteSaveFile, loadChallengeSlots, loadSaveSlots, persistChallengeSlots, persistSaveSlots, renameSaveFile, saveIdentityName, saveNeedsIdentityPrompt, updateSaveFile, type SaveFile, type SaveFileSlots } from './saveFiles';
import { dropMeta, loadMeta } from '../meta/progress';
import { BEATEN_MAX, CHALLENGES, beatenCount, challengeOf, challengeRecord, noteChallenge, type Challenge } from '../meta/challenges';
import { namingScene } from '../story/cutscenes';
import type { EyeDirector } from '../story/eyes';

export function SaveFileFlow({ eyes, challenges = false, onNamed, onEnterRitual, onClose }: { eyes: EyeDirector; /** The challenges' own files, instead of the three ordinary ones. */ challenges?: boolean; /** The name is known from here on, so the next cutscene can use it. */ onNamed: (name: string | null) => void; onEnterRitual: (slot: SaveFile) => void; onClose: () => void }) {
  const [slots, setSlots] = useState<SaveFileSlots>(() => challenges ? loadChallengeSlots() : loadSaveSlots()), persist = challenges ? persistChallengeSlots : persistSaveSlots;
  const [erasing, setErasing] = useState<string | null>(null);
  const [namingId, setNamingId] = useState<string | null>(null);
  const [namingPurpose, setNamingPurpose] = useState<'CREATE' | 'RENAME' | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [selected, setSelected] = useState<SaveFile | null>(null);
  const [nahiaFirst, setNahiaFirst] = useState(false);
  const [view, setView] = useState<'SLOTS' | 'IDENTITY' | 'TRANSITION'>('SLOTS');
  const nameInput = useRef<HTMLInputElement>(null);
  useEffect(() => { persist(slots); }, [slots]);
  useEffect(() => { if (namingId) nameInput.current?.focus(); }, [namingId]);
  const update = (next: SaveFileSlots) => { setSlots(next); persist(next); };
  const openSlot = (slot: SaveFile, currentSlots: SaveFileSlots = slots) => {
    if (eyes.busy) return;
    setSelected(slot);
    if (saveNeedsIdentityPrompt(slot)) { eyes.play('screen', namingScene('before'), () => { setNahiaFirst(false); setView('IDENTITY'); }); return; }
    const opened = updateSaveFile(currentSlots, slot.id, { lastOpenedAt: Date.now() });
    update(opened);
    const saved = opened.find(item => item?.id === slot.id);
    if (saved) eyes.blink('screen', () => onEnterRitual(saved));
  };
  const create = () => {
    const result = createSaveFile(slots, Date.now(), globalThis.crypto?.randomUUID?.() ?? `save-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    if (!result.slot) return;
    update(result.slots);
    setNameDraft(result.slot.name);
    setNamingId(result.slot.id);
    setNamingPurpose('CREATE');
  };
  const startChallenge = (challenge: Challenge) => {
    if (eyes.busy) return;
    const made = createChallengeSave(slots, challenge, challengeRecord(challenge.id).playerName);
    dropMeta(made.slot.id); update(made.slots); openSlot(made.slot, made.slots);
  };
  const submitName = (event: Event) => {
    event.preventDefault();
    if (!namingId || !nameDraft.trim()) return;
    const id = namingId;
    const isNew = namingPurpose === 'CREATE';
    const next = renameSaveFile(slots, id, nameDraft);
    update(next);
    setNamingId(null);
    setNamingPurpose(null);
    setNameDraft('');
    const slot = next.find(item => item?.id === id);
    if (isNew && slot) openSlot(slot, next);
  };
  const confirmIdentity = () => {
    if (!selected || eyes.busy) return;
    const next = confirmSaveIdentity(slots, selected.id, nahiaFirst);
    update(next);
    const saved = next.find(slot => slot?.id === selected.id);
    if (saved) { setSelected(saved); onNamed(saved.playerName); const challenge = challengeOf(saved.id); if (challenge) noteChallenge(challenge.id, { beaten: 0, playerName: saved.playerName }); }
    setView('TRANSITION');
  };
  if (view === 'IDENTITY' && selected) return <section class="save-flow identity-flow" role="dialog" aria-modal="true" aria-labelledby="identity-title">
    <div class="identity-circle"><h2 id="identity-title">{nahiaFirst ? 'N/Y' : 'Y/N'}</h2></div>
    <p class="identity-question">Are you <strong>{saveIdentityName(nahiaFirst)}</strong>?</p>
    <button type="button" class="identity-flip" onClick={() => setNahiaFirst(value => !value)}>Flip</button>
    <button type="button" class="identity-confirm" aria-label={`Confirm my name is ${saveIdentityName(nahiaFirst)}`} onClick={confirmIdentity}>✓</button>
    <button type="button" class="save-back identity-back" onClick={() => { if (!eyes.busy) eyes.blink('screen', () => { setView('SLOTS'); setSelected(null); }); }}>{challenges ? 'Back to challenges' : 'Back to saves'}</button>
  </section>;
  if (view === 'TRANSITION') {
    const fillDiameter = Math.hypot(window.innerWidth, window.innerHeight);
    return <section class="save-flow identity-transition" role="status" aria-label="Entering ritual"><div class="identity-glow-circle" style={{ width: `${fillDiameter}px`, height: `${fillDiameter}px` }} onAnimationEnd={event => { if (event.animationName === 'identity-circle-expand' && selected) eyes.play('screen', namingScene('after'), () => onEnterRitual(selected)); }}>{selected?.playerName}</div></section>;
  }
  if (challenges) return <section class="save-flow save-slots-flow" role="dialog" aria-modal="true" aria-labelledby="save-slots-title">
    <header><h2 id="save-slots-title">CHALLENGES</h2><p>The whole campaign, all six cults and Homecoming, under one rule. Each has its own save file.</p></header>
    <div class="save-slot-list">{CHALLENGES.map((challenge, index) => { const slot = slots[index] ?? null, record = challengeRecord(challenge.id), beaten = slot ? beatenCount(loadMeta(slot.id)) : 0; return <article class="save-slot challenge-slot" key={challenge.id}>
      <div class="challenge-about"><strong>{challenge.name}{record.won && <i> ✓ Beaten</i>}</strong><p>{challenge.text}</p>
        <small>{slot ? `This try: ${beaten} of ${BEATEN_MAX} beaten${slot.progress.runActive ? ` · in a run, round ${slot.progress.lastRound}` : ''}` : 'No save yet'} · Best: {Math.max(beaten, record.best)} of {BEATEN_MAX} · Deaths: {record.deaths}</small></div>
      <div class="save-slot-actions">{slot && erasing === challenge.id ? <><button type="button" onClick={() => setErasing(null)}>Keep it</button><button type="button" onClick={() => { noteChallenge(challenge.id, { beaten }); dropMeta(slot.id); update(deleteSaveFile(slots, slot.id)); setErasing(null); }}>Erase for good</button></> : <><button type="button" class="challenge-go" onClick={() => slot ? openSlot(slot) : startChallenge(challenge)}>{slot ? 'Continue' : 'Start'}</button>{slot && <button type="button" onClick={() => setErasing(challenge.id)}>Erase</button>}</>}</div>
    </article>; })}</div>
    <div class="save-flow-footer"><button type="button" class="save-back" onClick={onClose}>Back</button></div>
  </section>;
  return <section class="save-flow save-slots-flow" role="dialog" aria-modal="true" aria-labelledby="save-slots-title">
    <header><h2 id="save-slots-title">SAVE FILES</h2><p>Choose a file or create a new ritual record.</p></header>
    <div class="save-slot-list">{slots.map((slot, index) => <article class="save-slot" key={slot?.id ?? `empty-${index}`}>
      {slot ? <><button type="button" class="save-slot-open" onClick={() => openSlot(slot)} disabled={!!namingId}><span>{slot.name}</span><small>{slot.progress.ritualsStarted ? `Rituals ${slot.progress.ritualsStarted} · ${slot.progress.lastCult ?? 'No patron'} · Round ${slot.progress.lastRound}` : 'New save'}</small></button>
        {namingId === slot.id ? <form class="save-name-form" onSubmit={submitName}><input ref={nameInput} aria-label={`Name save slot ${index + 1}`} value={nameDraft} onInput={event => setNameDraft((event.currentTarget as HTMLInputElement).value)} maxLength={32} /><button type="submit" disabled={!nameDraft.trim()}>Save name</button></form> : <div class="save-slot-actions"><button type="button" onClick={() => { setNameDraft(slot.name); setNamingId(slot.id); setNamingPurpose('RENAME'); }}>Rename</button><button type="button" onClick={() => { dropMeta(slot.id); update(deleteSaveFile(slots, slot.id)); }}>Delete</button></div>}
      </> : <div class="save-slot-empty"><strong>EMPTY SLOT {index + 1}</strong><span>Ready for a new save.</span></div>}
    </article>)}</div>
    <div class="save-flow-footer"><button type="button" class="save-back" onClick={onClose}>Back</button><button type="button" class="save-create" disabled={slots.every(Boolean) || !!namingId} onClick={create}>Create new save</button></div>
  </section>;
}
