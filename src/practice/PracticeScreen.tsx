import { useEffect, useRef, useState } from 'preact/hooks';
import { assetRegistry } from '../assets/AssetRegistry';
import { blindspotOverridesScannerProtection, scannerInventoryForcesCategoryMode, BottomScanner } from '../ui/BottomScanner';
import { ChessWidget } from '../ui/ChessWidget';
import { PoolWidget } from '../ui/PoolWidget';
import { MinesWidget } from '../ui/MinesWidget';
import { PinballTable } from '../ui/PinballTable';
import { FieldFx, clickEffect, type FieldFxHandle } from '../ui/FieldFx';
import { RitualCanvas } from '../ui/RitualCanvas';
import { fieldBackground } from '../ui/fieldBackground';
import { directionalIndicationRules } from '../mechanics/CultMechanics';
import { MODIFIER_REGISTRY } from '../modifiers/ModifierCatalog';
import type { EmojiEntity } from '../data/emoji_taxonomy';
import { SYNERGY_CATALOG } from '../modifiers/SynergyCatalog';
import { SYNERGY_TEXT } from '../meta/synergyText';
import { mechanicOf } from './mechanics';
import { BossCyclePanel } from '../ui/BossCyclePanel';
import { PuzzlePrison } from '../ui/PuzzlePrison';
import { GAME_CONFIG } from '../config/GameConfig';
import { PracticeWorld, partsOf, taught } from './world';

const STEP = 16, label = (id: string) => MODIFIER_REGISTRY.getBoon(id)?.name ?? MODIFIER_REGISTRY.getHazard(id)?.name ?? id;
const Chips = ({ title, ids, temporary = [], me, off = [] }: { title: string; ids: readonly string[]; temporary?: readonly string[]; me: readonly string[]; /** Switched off by a boss for now: these, or all of them. */ off?: readonly string[] | true }) => {
  const kept = [...ids]; for (const id of temporary) kept.splice(kept.indexOf(id), 1);
  const names = (list: readonly string[], open: string, shut: string) => [...new Set(list)].map(id => { const n = list.filter(other => other === id).length; return <span key={open + id} class={off === true || off.includes(id) ? 'off' : me.includes(id) ? 'me' : ''}>{open}{label(id)}{n > 1 ? ` x${n}` : ''}{shut}</span>; });
  return <p class="practice-chips"><b>{title}</b> {ids.length ? <>{names(kept, '[', ']')}{names(temporary, '(', ')')}</> : '—'}</p>;
};

/** One Boon, Blight or synergy, alone with what it needs. Nothing here counts for the run or the save. */
export function PracticeScreen({ id, catalog, onDone, onClose }: { id: string; catalog: readonly EmojiEntity[]; onDone: (id: string) => void; onClose: () => void }) {
  const mechanic = mechanicOf(id), synergy = SYNERGY_CATALOG.find(one => one.id === id), parts = taught(id), known = parts.map(part => (MODIFIER_REGISTRY.getBoon(part) ?? MODIFIER_REGISTRY.getHazard(part))!);
  const item = mechanic ? { name: mechanic.name, description: mechanic.text, stackLimit: 1 } : synergy ? { name: synergy.name, description: SYNERGY_TEXT[id]!, stackLimit: Math.max(...known.map(part => part.stackLimit)) } : known[0]!, kind = mechanic ? mechanic.kind : synergy ? 'SYNERGY' : `${MODIFIER_REGISTRY.getBoon(id) ? 'BOON' : 'BLIGHT'} · ${known[0]!.tier.toUpperCase()}`;
  const world = useRef<PracticeWorld | null>(null), [, redraw] = useState(0), [floor, setFloor] = useState<1 | 2>(1), told = useRef(false), fx = useRef<FieldFxHandle | null>(null);
  const none = useRef<HTMLElement>(null);
  const all = partsOf(id), [finished, setFinished] = useState<ReadonlySet<number>>(new Set()), finishedRef = useRef(finished);
  world.current ??= new PracticeWorld(id, catalog);
  const show = () => redraw(n => n + 1), restart = (copies = world.current!.copies) => { world.current = new PracticeWorld(id, catalog, copies, world.current!.size, world.current!.part); setFloor(1); show(); }, goTo = (part: number) => { world.current = new PracticeWorld(id, catalog, undefined, world.current!.size, part); setFloor(1); show(); };
  useEffect(() => {
    let frame = 0, last = 0, owed = 0;
    const loop = (now: number) => {
      if (last) owed += Math.min(100, now - last);
      last = now;
      const before = owed; while (owed >= STEP) { world.current!.tick(STEP); owed -= STEP; }
      if (before >= STEP) { const { done, part } = world.current!; if (done && !finishedRef.current.has(part)) { finishedRef.current = new Set([...finishedRef.current, part]); setFinished(finishedRef.current); if (finishedRef.current.size === partsOf(id).length && !told.current) { told.current = true; onDone(id); } } show(); }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    const key = (event: KeyboardEvent) => {
      const down = event.type === 'keydown', pinball = world.current!.pinball, k = event.key.toLowerCase();
      if (k === 'escape') { if (down) { event.preventDefault(); event.stopPropagation(); onClose(); } return; }
      if (pinball && (k === 'a' || k === 'd')) { event.preventDefault(); const side = k === 'a' ? 'left' : 'right'; if (down) pinball.pressFlipper(side); else pinball.releaseFlipper(side); }
      if (down && !event.repeat && (k === '1' || k === '2') && world.current!.spend(k)) event.preventDefault();
      event.stopPropagation(); // The run behind this must not hear any of it.
    };
    window.addEventListener('keydown', key, true); window.addEventListener('keyup', key, true);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('keydown', key, true); window.removeEventListener('keyup', key, true); };
  }, [id]);
  const now = world.current, round = now.snapshot(), boss = now.scene.boss, bossScanner = round?.boss?.scanner, encounter = now.scene.cults[0] === 'HASTUR' && !!boss?.patrons.CoH, mono = !!round?.comboMonochrome || !!round?.boss?.monochrome || !!boss?.patrons.ToT, { boons, blights, temporary } = now.loadout, has = (other: string) => boons.includes(other) || blights.includes(other), many = (other: string) => [...boons, ...blights].filter(one => one === other).length;
  const entities = round ? [...round.ambient, ...round.additionalTargets, ...(round.target ? [round.target] : [])] : [], theme = now.scene.cults[0] ?? 'LILITH', background = fieldBackground(theme, entities.map(entity => entity.emoji), mono);
  const blind = many('BLINDSPOT'), overridden = blindspotOverridesScannerProtection(blind), immune = (has('TRUE_SIGHT_MATRIX') || !!round?.activeSynergies.some(one => one.id === 'OMNISCIENT_SIGHTLINE')) && !overridden, crisp = has('CRISP_TELEMETRY') && !overridden, category = scannerInventoryForcesCategoryMode(boons, blights);
  // As in a run: the scanner only says left or right, from the God-Machine's second phase or two copies of Directional Indication.
  const pointsOnly = boss?.patrons.ToT === 2 || directionalIndicationRules(many('DIRECTIONAL_INDICATION')).directionalCluesOnly;
  const shop = now.shop, nap = shop.isNyaRcolepticShopOpen, heart = assetRegistry.resolve('UI_HEART_FULL')?.src, limit = item.stackLimit;
  const board = now.pinball?.board, next = all.findIndex((_, index) => index !== now.part && !finished.has(index) && index > now.part), following = next >= 0 ? next : all.findIndex((_, index) => index !== now.part && !finished.has(index));
  return <div class="practice" role="dialog" aria-modal="true" aria-labelledby="practice-title" data-patron={theme}>
    <header><div><small>PRACTICE · {kind}</small><h2 id="practice-title">{item.name}</h2></div>
      {limit > 1 && <div class="practice-copies" aria-label="Copies"><button type="button" aria-label="One copy fewer" disabled={now.copies <= 1} onClick={() => restart(now.copies - 1)}>−</button><b>x{now.copies}</b><button type="button" aria-label="One copy more" disabled={now.copies >= limit} onClick={() => restart(now.copies + 1)}>+</button></div>}
      <button type="button" class="practice-close" onClick={onClose}>LEAVE</button></header>
    <div class="practice-body">
      <main>
        {round && <div class={`field-frame practice-field${round.boss?.flipped ? ' hastur-viewport-flipped' : ''}`}><RitualCanvas sins={round.sins} theme={theme} modeComposition={round.modeComposition} entities={entities} synergyIds={round.activeSynergies.map(one => one.id)} boss={round.boss} viewportFlipped={!!round.boss?.flipped} activeRegion={round.testActiveRegion} yarnball={round.yarnball} prideFlag={round.prideFlag} coralLine={round.coralLine} cornerTendrilProgress={round.cornerTendrilProgress} cornerTendrilTelegraph={round.cornerTendrilTelegraph} cursorLocked={round.cursorLocked} cursorMatters={round.cursorMatters} fingerMark={round.fingerMark} laserBurn={round.laserBurn} scorches={round.scorches} laserX={round.laserX} laserTelegraphing={round.laserTelegraphing} laserHalf={round.laserHalf} coralReachPx={round.coralReachPx} unlockDirection={round.unlockDirection} unlockProgress={round.unlockProgress} unlockHandleRadiusPx={round.unlockHandleRadiusPx} canvasBlur={round.canvasBlur} comboWhiteoutMs={round.comboWhiteout} omniscientStacks={many('OMNISCIENT_LENS')} splitField={round.splitField} quadrantSplit={round.quadrantSplit} quadrantLock={has('QUADRANT_LOCK')} monochrome={mono} background={background} showCoralLines={round.coralLine !== null}
          onCoralClick={(x, y) => now.engine?.triggerCoralTentacle(x, y)} onPointerDown={(x, y) => now.engine?.pointerDown(x, y)} onPointerUp={(x, y) => !!now.engine?.pointerUp(x, y)} onPointerMove={(x, y, kind) => now.move(x, y, kind)} onPointerLeave={kind => now.engine?.pointerLeave(kind)} onFieldClick={(x, y, end, heldMs) => { const before = now.snapshot(), grace = now.clickEnd(x, y, end, heldMs), after = now.snapshot(); if (before && after) fx.current?.play(x, y, clickEffect(before, after, grace)); show(); }} onFieldResize={(width, height) => now.resize(width, height)} />
          <FieldFx handle={fx} hearts={round.hearts} live={round.status === 'ACTIVE'} flipped={!!round.boss?.flipped} />
          {now.jumbled && <PuzzlePrison rows={GAME_CONFIG.godMachine.puzzleRows} columns={GAME_CONFIG.godMachine.puzzleColumns} onSolved={() => { now.solved(); show(); }} />}
          {round.boss?.notice && <BossCyclePanel cycles={[]} notice={round.boss.notice} />}
          {now.ending && <div class="field-prompt"><strong>{now.ending}</strong></div>}</div>}
        {now.choosing && <div class="practice-shop"><h3>KEEP {Math.max(1, shop.protectedBoonCapacity() - shop.protectedBoons().length)} MORE</h3><div>{[...new Set(boons)].filter(boon => boon !== 'VAULT_LOCK').map(boon => <button key={boon} type="button" disabled={shop.protectedBoons().includes(boon)} onClick={() => { now.protect(boon); show(); }}><strong>{label(boon)}</strong><small>{MODIFIER_REGISTRY.getBoon(boon)?.description}</small></button>)}</div></div>}
        {now.scene.place === 'shop' && !now.choosing && <div class="practice-shop"><p><b>{now.wallet.balance}</b> Souls</p>
          <h3>BOONS <button type="button" onClick={() => { now.reroll(); show(); }} disabled={now.wallet.balance < shop.boonRerollCost}>Reroll · {shop.boonRerollCost} Souls</button></h3>
          <div>{Array.from({ length: shop.offerSlots.boons }, (_, index) => { const offer = nap ? shop.nyarlathotepOfferAt(index) : null, boon = offer?.boon ?? (nap ? null : shop.boonOfferAt(index)), price = offer ? shop.freeBoonOffersRemaining ? 0 : offer.price : shop.boonPriceAt(index); return boon ? <button key={index} type="button" disabled={now.wallet.balance < price} onClick={() => { now.buy(index); show(); }}><strong>{boon.name}{offer && offer.stacks > 1 ? ` x${offer.stacks}` : ''}</strong><small>{price} Souls. {boon.description}</small></button> : <span key={index} class="empty">Empty slot</span>; })}</div>
          {nap ? <><h3>HEARTS</h3><div>{shop.heartRecoveryOffers.map(offer => <button key={offer.slot} type="button" disabled={!shop.canBuyHeartRecovery(offer.slot)} onClick={() => { now.buyHeart(offer.slot); show(); }}><strong>+{offer.heartsRestored} Heart</strong><small>{offer.cost} Souls</small></button>)}</div></>
            : <><h3>BLIGHTS · TAKE {shop.hazardsRemainingToTake}</h3><div>{shop.offeredHazards.slice(0, shop.offerSlots.blights).map(blight => <button key={blight.id} type="button" class="blight" disabled={!shop.hazardsRemainingToTake} onClick={() => { now.take(blight.id); show(); }}><strong>{blight.name}</strong><small>{blight.description}</small></button>)}</div></>}
          <button type="button" class="practice-next" onClick={() => { now.openShop(); show(); }}>NEXT SHOP</button></div>}
        {now.pinball && board && <div class="practice-pinball"><PinballTable model={now.pinball} floor={floor} editMode={has('PINBALL_PARTS_BOON')} interactionAllowed onPickupPart={() => undefined} onMoveAttachmentPoint={(point, x, y) => { if (board.moveAttachmentPoint(point, x, y, floor)) now.built(); show(); }} onPlacePart={(part, x, y) => { if (board.place(part, floor, x, y)) now.built(); show(); }} />
          <div class="event-pair"><button type="button" onPointerDown={() => now.pinball!.pressFlipper('left')} onPointerUp={() => now.pinball!.releaseFlipper('left')} onPointerLeave={() => now.pinball!.releaseFlipper('left')}>LEFT · A</button><button type="button" onPointerDown={() => now.pinball!.pressFlipper('right')} onPointerUp={() => now.pinball!.releaseFlipper('right')} onPointerLeave={() => now.pinball!.releaseFlipper('right')}>RIGHT · D</button></div>
          <p>{now.pinball.score} points{board.secondFloor && <button type="button" onClick={() => setFloor(floor === 1 ? 2 : 1)}>SHOWING FLOOR {floor} · SWITCH</button>}</p></div>}
      </main>
      <aside>
        <p class="practice-what">{item.description}</p>
        {all.length > 1 && <nav class="practice-parts" aria-label="Parts of this tutorial">{all.map((part, index) => <button key={index} type="button" class={index === now.part ? 'selected' : ''} aria-current={index === now.part ? 'step' : undefined} aria-label={`Part ${index + 1} of ${all.length}: ${part.title ?? 'The basics'}${finished.has(index) ? ', done' : ''}`} onClick={() => goTo(index)}>{finished.has(index) ? '✓' : index + 1}</button>)}<strong>{now.scene.title ?? 'The basics'}</strong></nav>}
        <ol>{now.scene.steps.map((step, index) => <li key={index} class={index < now.at ? 'done' : index === now.at ? 'now' : ''}>{step.say}{index === now.at && <small>{step.task === 'watch' ? `${Math.ceil(step.n - now.count)}s` : step.n > 1 ? `${now.count} of ${step.n}` : ''}</small>}</li>)}</ol>
        {now.done ? <div class="practice-end" role="status"><strong>{following >= 0 ? `Next: ${all[following]!.title ?? 'The basics'}.` : `That is ${item.name}.`}</strong><div class="event-pair"><button type="button" onClick={() => restart()}>AGAIN</button>{following >= 0 ? <button type="button" class="event-go" onClick={() => goTo(following)}>NEXT PART</button> : <button type="button" class="event-go" onClick={onClose}>DONE</button>}</div></div>
          : now.step?.task === 'finish' ? <button type="button" class="practice-next" onClick={() => now.endRound()}>END THE ROUND</button> : null}
        {id === 'FORTUNE_OF_VAULT' && <div class="event-pair"><button type="button" disabled={!!round?.fortuneCooldowns?.healMs} onClick={() => { now.spend('1'); show(); }}>1 · HEAL</button><button type="button" disabled={!!round?.fortuneCooldowns?.freezeMs} onClick={() => { now.spend('2'); show(); }}>2 · FREEZE</button></div>}
        {many('MINIGAME_TIME_DILATION') > 0 && <button type="button" class="practice-next" disabled={now.ability.active} onClick={() => now.slowTime()}>{now.ability.active ? 'TIME IS SLOW' : 'SLOW TIME'}</button>}
        {now.chess && <ChessWidget game={now.chess} panelRef={none} handleRef={none} secondaryHandleRef={none} onChange={() => { now.chessMoved(true); show(); }} />}
        {now.pool && <PoolWidget game={now.pool} panelRef={none} handleRef={none} secondaryHandleRef={none} onChange={show} />}
        {now.mines && <MinesWidget game={now.mines} panelRef={none} handleRef={none} secondaryHandleRef={none} onDig={() => now.dug()} onChange={show} />}
        {round && <p class="practice-vitals"><span aria-label={`${round.hearts} Hearts`} onClick={() => { const engine = now.engine; if (round.leakingLife) return; engine?.clearHeartTentacle(); }}>{Array.from({ length: round.maximumHearts }, (_, index) => { const last = index === round.hearts - 1; return <img key={index} src={heart} alt="" class={index >= round.hearts ? 'lost' : last && round.heartTentacled ? 'held' : round.leakingLife?.heartIndex === index ? 'leaking' : ''} style={last && round.corruption ? { filter: `brightness(${1 - round.corruption})` } : undefined} onClick={() => { if (round.leakingLife) now.engine?.clickHeart(index); }} />; })}</span>{now.scene.boss?.drain && now.pinball && <em>{Math.round(now.pinball.score)} points</em>}{!!round.blueHeartShields && <span aria-label={`${round.blueHeartShields} blue Hearts`}>{'💙'.repeat(round.blueHeartShields)}</span>}{round.leakingLife && <em>{round.leakingLife.count} of {round.leakingLife.maximum} ghosts on Heart {round.leakingLife.heartIndex + 1}</em>}{round.heartTentacled && <em>Caught. Click it.</em>}{round.corruption > 0 && <em>{Math.round(round.corruption * 3)}/3 corrupted</em>}<b>{round.souls} Souls</b></p>}
        {round && <p class="practice-said">{round.lastOutcome}</p>}
        {round && <div class="practice-scanners"><BottomScanner docked={false} fade={bossScanner?.fade ?? 1} directionalOnly={pointsOnly} emojiOnly={encounter} scannerEmoji={round.scannerEmoji} blank={!!boss?.blank} monochrome={mono} crispCopies={many('CRISP_TELEMETRY')} comboVisualFlip={round.comboScannerFlip} modeComposition={round.modeComposition} synergyIds={[]} ownedModifierIds={[]} target={round.target && bossScanner?.swap ? { ...round.target, emoji: bossScanner.swap } : round.target} additionalTargets={[...round.additionalTargets, ...round.scannerAdditionalTargets]} remainingMs={round.targetRemainingMs} status={round.status} clue={round.scannerClue} visible={(round.scannerVisible || round.scannerOpacity >= 1) && !bossScanner?.blank && !bossScanner?.flicker && !round.scannerFlicker?.blank} flickering={!!round.scannerFlicker} oddOutVisible={round.scannerOddOutVisible} hint={round.scannerHint} showTaxonomy={category} forceCategoryMode={category} showAllCategories={has('SCRAMBLED_FREQUENCIES')} scrambledFrequencies={has('SCRAMBLED_FREQUENCIES')} chromaticStacks={immune ? 0 : many('CHROMATIC_BLINDNESS')} maskedBadges={[...round.synergyMaskedBadges, ...(bossScanner?.masked ?? [])]} subTagScrambleStacks={immune ? 0 : many('SUB_TAG_SCRAMBLE')} subTagTetherStacks={many('SUB_TAG_TETHER')} scannerDisabled={!immune && has('COMPLETE_ECLIPSE')} oddOutClues={round.scannerOddOutClues} direction={pointsOnly && !round.directionalClueMasked ? round.target?.side : undefined} blindspotStacks={immune ? 0 : blind} attributeLock={has('ATTRIBUTE_LOCK')} sealBreakerStacks={immune ? 0 : many('SEAL_BREAKER')} crispTelemetry={crisp} emojiCatalog={catalog} arenaBackground={background} /></div>}
        <Chips title="BOONS" ids={boons} temporary={temporary.filter(one => MODIFIER_REGISTRY.getBoon(one))} me={parts} off={round?.boss?.suspended.boons || round?.boss?.suspended.ids} /><Chips title="BLIGHTS" ids={blights} temporary={temporary.filter(one => MODIFIER_REGISTRY.getHazard(one))} me={parts} off={round?.boss?.suspended.blights || round?.boss?.suspended.ids} />
      </aside>
    </div>
  </div>;
}
