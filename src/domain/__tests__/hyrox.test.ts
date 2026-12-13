import data from '../../data/exercises.json';
import { HYROX_WORKOUTS, nextMove, sessionMinutes } from '../hyrox';

const list = (Array.isArray(data) ? data : (data as any).exercises) as { id: string; equipment: string }[];
const byId = new Map(list.map((e) => [e.id, e]));

test('every session uses real exercises that need only its kit', () => {
  expect(new Set(HYROX_WORKOUTS.map((w) => w.id)).size).toBe(HYROX_WORKOUTS.length);
  for (const w of HYROX_WORKOUTS) {
    for (const e of w.exercises) {
      // The library files the carry under "other"; it is done with the dumbbells.
      const need = e.exerciseId === 'Farmers_Walk' ? 'dumbbell' : byId.get(e.exerciseId)?.equipment;
      expect(['body only', w.kit]).toContain(need);
    }
    expect(sessionMinutes(w)).toBeGreaterThanOrEqual(15);
    expect(sessionMinutes(w)).toBeLessThanOrEqual(75);
  }
});

test('moves go round by round', () => {
  const ex = HYROX_WORKOUTS[0].exercises;
  const done: Record<string, number> = {};
  const order: string[] = [];
  for (let id = nextMove(ex, (x) => done[x] ?? 0); id; id = nextMove(ex, (x) => done[x] ?? 0)) {
    order.push(id);
    done[id] = (done[id] ?? 0) + 1;
  }
  expect(order).toEqual([1, 2, 3].flatMap(() => ex.map((e) => e.exerciseId)));
});
