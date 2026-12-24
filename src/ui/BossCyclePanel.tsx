import type { ActiveCycle } from '../mechanics/BossBlueprint';

/** Names the boss rules in play, what they ask of you, and how long each has left. */
export function BossCyclePanel({ cycles, notice }: { cycles: readonly ActiveCycle[]; notice: { readonly title: string; readonly text: string } | null }) {
  const crowded = cycles.length > 2;
  return <div class="boss-cycles" aria-live="polite">
    {notice && <div class="boss-notice"><strong>{notice.title}</strong>{notice.text && <span>{notice.text}</span>}</div>}
    <div class="boss-cycle-row">{cycles.map(cycle => <div class="boss-cycle" key={cycle.id} title={cycle.text}>
      <strong>{cycle.label}</strong>
      {!crowded && <span>{cycle.text}</span>}
      <i style={{ width: `${Math.max(0, Math.min(100, cycle.remainingMs / Math.max(1, cycle.durationMs) * 100))}%` }} />
    </div>)}</div>
  </div>;
}
