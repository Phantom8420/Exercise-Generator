import { buildPlan, WEEKLY_CARDIO_CAP, type Mark } from '../leanplan';

// 2026-01-05 is a Monday.
const MON = '2026-01-05';
const plan = (marks: Record<string, Mark> = {}) => buildPlan(MON, '2026-02-01', marks);
const kinds = (p: ReturnType<typeof plan>, i: number) => p[i].slots.map((s) => s.kind);

describe('leanplan', () => {
  it('lays out the base week, with Sunday a full rest', () => {
    const p = plan();
    expect([0, 1, 2, 3, 4, 5, 6].map((i) => kinds(p, i)[0])).toEqual(['lift', 'mma', 'cardio', 'lift', 'mma', 'lift', 'rest']);
    expect(p[6].cardio).toBe('walk');
  });

  it('shows cardio days: Wed planned, lift days ok, MMA days walk only', () => {
    const p = plan();
    expect(p[2].cardio).toBe('planned');
    expect(p[0].cardio).toBe('ok');
    expect(p[1].cardio).toBe('walk');
    expect(p[4].cardio).toBe('walk');
  });

  it('stops offering cardio once the weekly cap is used', () => {
    // a missed Wednesday moves to Thursday; with Wed's own slot that is 2, so no other day offers cardio
    const p = plan({ '2026-01-07': 'missed' });
    expect(p[3].cardio).toBe('planned');
    expect(p[0].cardio).toBe('walk');
    expect(p[5].cardio).toBe('walk');
  });

  it('moves a missed lift to the next free non-MMA day and never doubles up', () => {
    const p = plan({ [MON]: 'missed' });
    expect(kinds(p, 1)).toEqual(['mma']); // Tue has MMA, so skipped
    expect(p[2].slots.some((s) => s.kind === 'lift' && s.from === 'Mon')).toBe(true);
    expect(p[3].slots.filter((s) => s.kind === 'lift')).toHaveLength(1);
  });

  it('never moves anything onto Sunday', () => {
    const p = plan({ '2026-01-10': 'missed' }); // Saturday lift
    expect(p[6].slots.every((s) => s.kind === 'rest')).toBe(true);
    expect(p[5].notes.join(' ')).toContain('not made up');
  });

  it('turns a missed MMA into one easy cardio session, not another MMA', () => {
    const p = plan({ '2026-01-06': 'missed' });
    expect(p.flatMap((d) => d.slots).filter((s) => s.kind === 'mma' && s.from)).toHaveLength(0);
    const moved = p.slice(0, 7).flatMap((d) => d.slots).filter((s) => s.from === 'Tue');
    expect(moved).toHaveLength(1);
    expect(moved[0].kind).toBe('cardio');
  });

  it('drops a moved session that is missed again', () => {
    const p = plan({ [MON]: 'missed', '2026-01-07': 'missed' });
    expect(p[2].notes.join(' ')).toContain('dropped');
  });
});
