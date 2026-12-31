import { addDays, daysBetween, weekdayOf } from './dates';

export type Kind = 'lift' | 'mma' | 'cardio' | 'rest';
export type Mark = 'done' | 'missed';

export interface Slot {
  kind: Kind;
  title: string;
  minutes: number;
  /** Set when this session was moved here from a missed day. */
  from?: string;
}

/** planned: a cardio session is scheduled; ok: an easy session fits; walk: steps only. */
export type CardioStatus = 'planned' | 'ok' | 'walk';

export interface PlanDay {
  date: string;
  slots: Slot[];
  mark?: Mark;
  cardio: CardioStatus;
  notes: string[];
}

export const PLAN_DAYS = 90;
/** More cardio than this on a deep deficit costs muscle faster than it burns fat. */
export const WEEKLY_CARDIO_CAP = 2;
export const EXTRA_CARDIO_MIN = 20;
export const SUNDAY = 6;

// Mon … Sun. Sunday is a full rest day: no MMA, no lifting, no cardio.
const WEEK: Slot[][] = [
  [{ kind: 'lift', title: 'Lift A', minutes: 40 }],
  [{ kind: 'mma', title: 'MMA', minutes: 90 }],
  [{ kind: 'cardio', title: 'Easy cardio', minutes: 30 }],
  [{ kind: 'lift', title: 'Lift B', minutes: 40 }],
  [{ kind: 'mma', title: 'MMA', minutes: 90 }],
  [{ kind: 'lift', title: 'Lift C', minutes: 40 }],
  [{ kind: 'rest', title: 'Rest and refeed', minutes: 0 }],
];

const NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const has = (d: PlanDay, k: Kind) => d.slots.some((s) => s.kind === k);
const mondayOf = (date: string) => addDays(date, -weekdayOf(date));

/**
 * Lays out the plan from `start` through `end`, moving missed sessions to the next day that can take them.
 * Rules: a lift moves to the next of the following 2 days with no MMA and no lift, never Sunday.
 * A missed MMA or cardio session becomes one easy cardio session within 3 days, if the weekly cap allows.
 * Nothing is ever doubled up, and a moved session that is missed again is dropped.
 */
export function buildPlan(start: string, end: string, marks: Record<string, Mark>): PlanDay[] {
  const days: PlanDay[] = [];
  for (let d = start; daysBetween(d, end) >= 0; d = addDays(d, 1)) {
    days.push({
      date: d,
      slots: WEEK[weekdayOf(d)].map((s) => ({ ...s })),
      mark: marks[d],
      cardio: 'walk',
      notes: [],
    });
  }
  const at = (date: string) => days[daysBetween(start, date)];
  const cardioIn = (date: string) => {
    const mon = mondayOf(date);
    let n = 0;
    for (let i = 0; i < 7; i++) n += at(addDays(mon, i))?.slots.filter((s) => s.kind === 'cardio').length ?? 0;
    return n;
  };
  const cardioFits = (t: PlanDay) => weekdayOf(t.date) !== SUNDAY && !has(t, 'mma') && !has(t, 'cardio') && cardioIn(t.date) < WEEKLY_CARDIO_CAP;

  for (const day of days) {
    if (day.mark !== 'missed') continue;
    const from = NAMES[weekdayOf(day.date)];
    for (const s of day.slots.filter((x) => x.kind !== 'rest')) {
      if (s.from) {
        day.notes.push(`${s.title} dropped: missed twice, not made up again.`);
        continue;
      }
      let placed = false;
      if (s.kind === 'lift') {
        const t = [1, 2].map((i) => at(addDays(day.date, i))).find((x) => x && weekdayOf(x.date) !== SUNDAY && !has(x, 'mma') && !has(x, 'lift'));
        if (t) {
          t.slots.push({ ...s, from });
          placed = true;
        }
      } else {
        const t = [1, 2, 3].map((i) => at(addDays(day.date, i))).find((x) => x && cardioFits(x));
        if (t) {
          t.slots.push({ kind: 'cardio', title: 'Easy cardio', minutes: s.kind === 'cardio' ? s.minutes : EXTRA_CARDIO_MIN + 10, from });
          placed = true;
        }
      }
      if (!placed) day.notes.push(`${s.title} not made up: no free day. It is never doubled up.`);
    }
  }
  for (const day of days) {
    day.cardio = has(day, 'cardio') ? 'planned' : cardioFits(day) ? 'ok' : 'walk';
  }
  return days;
}

export const cardioLabel = (c: CardioStatus) => (c === 'planned' ? 'Cardio day' : c === 'ok' ? 'Cardio ok' : 'Walk only');
