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

// ---------- food ladder ----------
export interface Rung {
  kcal: number;
  protein: number;
  add: string;
}
export const RUNGS: Rung[] = [
  { kcal: 1050, protein: 52, add: '2 milk, 2 parathas, 1 whey scoop. Nothing else.' },
  { kcal: 1350, protein: 110, add: 'Add 8 egg whites or 50 g soya chunks, and 250 g curd.' },
  { kcal: 1700, protein: 150, add: 'Add 150 g chicken or paneer at lunch and 1 cup dal.' },
  { kcal: 1900, protein: 170, add: 'Three whole-food meals with rice, plus the shake.' },
];
export const TRIPWIRES = [
  'Dizziness, near fainting, or a racing heart at rest',
  'Sleep falling apart for 3 or more nights',
  'Main lifts down 10% or more',
  'Illness or any injury',
  'Cannot get through MMA',
];

// ---------- weight ----------
// Expected fraction of starting weight by day: fast water loss first, then it slows.
const CURVE: [number, number][] = [[0, 1], [30, 0.931], [60, 0.881], [90, 0.844]];
export function expectedWeightKg(startKg: number, dayNo: number): number {
  const d = Math.min(90, Math.max(0, dayNo));
  for (let i = 1; i < CURVE.length; i++) {
    const [d0, f0] = CURVE[i - 1];
    const [d1, f1] = CURVE[i];
    if (d <= d1) return startKg * (f0 + ((f1 - f0) * (d - d0)) / (d1 - d0));
  }
  return startKg * CURVE[CURVE.length - 1][1];
}

/** Average of the last 7 days minus the 7 days before; negative means losing. Null if either window is empty. */
export function weeklyChangeKg(points: { date: string; kg: number }[], now: string): number | null {
  const avg = (from: number, to: number) => {
    const w = points.filter((p) => daysBetween(p.date, now) >= from && daysBetween(p.date, now) < to);
    return w.length ? w.reduce((s, p) => s + p.kg, 0) / w.length : null;
  };
  const a = avg(0, 7);
  const b = avg(7, 14);
  return a == null || b == null ? null : a - b;
}
export const MAX_WEEKLY_LOSS_KG = 1.5;

// ---------- benchmark ----------
export interface Bench {
  date: string;
  seconds: number;
  restHr: number | null;
}
export const BENCH_DAYS = [0, 28, 56, 84];
export type Level = 'ok' | 'watch' | 'stepup';

export function benchVerdict(base: Bench, now: Bench): { level: Level; slower: number; text: string } {
  const slower = (now.seconds - base.seconds) / base.seconds;
  const hrUp = base.restHr != null && now.restHr != null ? now.restHr - base.restHr : 0;
  const pct = `${Math.round(Math.abs(slower) * 100)}%`;
  const delta = slower >= 0 ? `${pct} slower` : `${pct} faster`;
  if (slower > 0.1 || hrUp >= 8) return { level: 'stepup', slower, text: `${delta}${hrUp >= 8 ? `, resting heart rate up ${hrUp}` : ''}. Move up a food rung for 7 days, then retest.` };
  if (slower > 0.05) return { level: 'watch', slower, text: `${delta}. Watch it, and add an easy walk instead of cardio.` };
  return { level: 'ok', slower, text: `${delta}. On track, stay put.` };
}

/** "25:30" or "25.5" minutes → seconds; null if it is not a time. */
export function parseTime(s: string): number | null {
  const m = /^(\d{1,3}):([0-5]?\d)$/.exec(s.trim());
  if (m) return +m[1] * 60 + +m[2];
  const v = parseFloat(s.replace(',', '.'));
  return v > 0 && /^[\d.,]+$/.test(s.trim()) ? Math.round(v * 60) : null;
}
export const fmtTime = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
