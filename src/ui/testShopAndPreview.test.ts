import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');

describe('pre-run HUD previews and repeat TEST shops', () => {
  it('renders the same movable Chess and Pool panels during setup, between rounds, and active play', () => {
    expect(app.match(/<ChessWidget\b/g)).toHaveLength(1);
    expect(app.match(/<PoolWidget\b/g)).toHaveLength(1);
    expect(app).toContain('chessRef.current.backlineStacks !== backlineStacks');
    expect(app).toContain('chessRef.current.pawnStacks !== pawnStacks');
    expect(app).toContain("useDraggableDock('chess'");
    expect(app).toContain("useDraggableDock('pool'");
    expect(app).toContain("cult === 'BROTHERHOOD' || (cult === 'TEST' && testCultStack.includes('BROTHERHOOD'))");
    expect(app).toContain('previewPinball && !pinballRef.current');
  });

  it('keeps scanner visibility toggling isolated from preview HUD game activation', () => {
    expect(app).toContain('onChange={event => setHideAllScanners(!(event.currentTarget as HTMLInputElement).checked)}');
    const previewEffect = app.slice(app.indexOf('const previewPinball = shouldActivatePinball'), app.indexOf('  const currentModifierEntries', app.indexOf('const previewPinball = shouldActivatePinball')));
    expect(previewEffect).toContain('createPinballWidget(0)');
    expect(previewEffect).not.toContain('hideAllScanners');
    expect(previewEffect).not.toContain('setHideAllScanners');
    expect(previewEffect).not.toContain('scannerVisible');
  });

  it('reopens the slot-free TEST shop after every completed TEST round and defers the next ritual', () => {
    const testEnd = app.indexOf("if (chosen === 'TEST') {");
    const standardEnd = app.indexOf('if (isBoss) {', testEnd);
    const testRoundEnd = app.slice(testEnd, standardEnd);
    expect(testRoundEnd).toContain('nextTestRoundNumber(roundNumber)');
    expect(testRoundEnd).toContain('configureDraft(nextTestRound, false, { cult: \'TEST\' })');
    expect(testRoundEnd).toContain('setTestShopActive(true)');
    expect(testRoundEnd).toContain("transitionTo('SHOP')");
    expect(testRoundEnd).toContain('testCultStack, true');

    const customShopStart = app.indexOf('{testShopActive && <div class="test-ritual-shop"');
    const regularShopStart = app.indexOf('{!testShopActive && (inShop ||', customShopStart);
    const customShop = app.slice(customShopStart, regularShopStart);
    expect(customShop).toContain('ADD ×1 · FREE');
    expect(customShop).toContain('REMOVE ×1');
    expect(customShop).toContain('START RITUAL');
    expect(customShop).not.toMatch(/shop-offer-grid|reroll|REQUIRED/);
    expect(app).toContain('!testShopActive && (inShop ||');
  });
});
