import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { GameStateMachine } from '../core/GameStateMachine';

describe('failure and menu navigation', () => {
  it('routes ritual failure to Cult Select and separates the menu Cult Select and Title actions', () => {
    const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
    const machine = new GameStateMachine('ROUND_ACTIVE');
    machine.transition('BAD_END');
    machine.transition('CULT_SELECT');
    expect(machine.state).toBe('CULT_SELECT');
    expect(app).toContain("const toCultSelect = () => leave('screen', () => startAgain('CULT_SELECT'))");
    expect(app).toContain('onClick={toCultSelect}>RETURN TO CULT SELECT</button>');
    expect(app).toContain('onClick={toCultSelect}>TO CULT SELECT</button>');
    expect(app).toContain("startAgain('TITLE')");
    expect(app).toContain('<button onClick={goToTitle}>TITLE</button>');
    expect(app).not.toContain('<button onClick={goHome}>HOME</button>');
  });
});
