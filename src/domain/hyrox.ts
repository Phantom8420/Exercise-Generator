import { estimatedMinutes } from './generator';
import type { PlannedExercise } from './types';

export type Kit = 'none' | 'bands' | 'dumbbell';

/** The eight race stations, in race order. Each follows a 1 km run. */
export const STATIONS = [
  'SkiErg', 'Sled push', 'Sled pull', 'Burpee broad jumps', 'Rowing', 'Farmers carry', 'Sandbag lunges', 'Wall balls',
] as const;
export type Station = (typeof STATIONS)[number];

export interface HyroxMove extends PlannedExercise {
  /** The station this move stands in for; none for support work. */
  station: Station | null;
}

export interface HyroxWorkout {
  id: string;
  name: string;
  blurb: string;
  level: 'beginner' | 'intermediate';
  kit: Kit;
  /** No jumping, so fine above neighbours. */
  quiet: boolean;
  /** Run 1 km before each round. */
  run: boolean;
  exercises: HyroxMove[];
}

type Move = [exerciseId: string, station: Station | null, reps: number];

/** Done as rounds: one set of each move, `rounds` times over. */
const rounds = (n: number, restS: number, moves: Move[]): HyroxMove[] =>
  moves.map(([exerciseId, station, reps]) => ({ exerciseId, station, sets: n, repMin: reps, repMax: reps, restS }));

export const HYROX_WORKOUTS: HyroxWorkout[] = [
  {
    id: 'first-hyrox', name: 'First HYROX session', level: 'beginner', kit: 'none', quiet: true, run: true,
    blurb: 'Three short rounds to learn how legs feel running after lunges.',
    exercises: rounds(3, 60, [
      ['Bodyweight_Walking_Lunge', 'Sandbag lunges', 20],
      ['Bodyweight_Squat', 'Wall balls', 20],
      ['Incline_Push-Up', 'Burpee broad jumps', 10],
      ['Mountain_Climbers', 'Sled push', 30],
    ]),
  },
  {
    id: 'half-race', name: 'Half race, no kit', level: 'intermediate', kit: 'none', quiet: false, run: true,
    blurb: 'Four rounds, about half the race running. Needs open space.',
    exercises: rounds(4, 30, [
      ['Mountain_Climbers', 'Sled push', 40],
      ['Standing_Long_Jump', 'Burpee broad jumps', 10],
      ['Pushups', 'Burpee broad jumps', 10],
      ['Superman', 'Rowing', 20],
      ['Bodyweight_Walking_Lunge', 'Sandbag lunges', 30],
      ['Freehand_Jump_Squat', 'Wall balls', 25],
    ]),
  },
  {
    id: 'run-legs', name: 'Run on tired legs', level: 'intermediate', kit: 'none', quiet: false, run: true,
    blurb: 'Six runs with just the two stations that wreck your stride.',
    exercises: rounds(6, 30, [
      ['Bodyweight_Walking_Lunge', 'Sandbag lunges', 30],
      ['Freehand_Jump_Squat', 'Wall balls', 20],
    ]),
  },
  {
    id: 'hotel-room', name: 'Hotel room', level: 'beginner', kit: 'none', quiet: true, run: false,
    blurb: 'Station strength with no running and no noise.',
    exercises: rounds(4, 45, [
      ['Split_Squats', 'Sandbag lunges', 12],
      ['Bodyweight_Squat', 'Wall balls', 25],
      ['Inchworm', 'Burpee broad jumps', 8],
      ['Pushups', 'Burpee broad jumps', 10],
      ['Superman', 'SkiErg', 20],
      ['Dead_Bug', null, 16],
    ]),
  },
  {
    id: 'broad-jumps', name: 'Burpee broad jump builder', level: 'intermediate', kit: 'none', quiet: false, run: false,
    blurb: 'The burpee broad jump split into its parts, then repeated.',
    exercises: rounds(5, 60, [
      ['Inchworm', 'Burpee broad jumps', 8],
      ['Pushups', 'Burpee broad jumps', 10],
      ['Standing_Long_Jump', 'Burpee broad jumps', 10],
      ['Rocket_Jump', 'Wall balls', 10],
    ]),
  },
  {
    id: 'one-band', name: 'Pull stations, one band', level: 'beginner', kit: 'bands', quiet: true, run: true,
    blurb: 'A band covers the pulling that bodyweight misses.',
    exercises: rounds(3, 45, [
      ['Band_Pull_Apart', 'SkiErg', 20],
      ['Monster_Walk', 'Sled push', 20],
      ['Upright_Row_-_With_Bands', 'Sled pull', 15],
      ['Squats_-_With_Bands', 'Wall balls', 20],
      ['Shoulder_Press_-_With_Bands', 'Wall balls', 15],
    ]),
  },
  {
    id: 'one-pair', name: 'One pair of dumbbells', level: 'intermediate', kit: 'dumbbell', quiet: true, run: true,
    blurb: 'The hotel gym version. Carry reps are steps.',
    exercises: rounds(4, 60, [
      ['Bent_Over_Two-Dumbbell_Row', 'Sled pull', 12],
      ['Stiff-Legged_Dumbbell_Deadlift', 'Rowing', 12],
      ['Farmers_Walk', 'Farmers carry', 60],
      ['Dumbbell_Lunges', 'Sandbag lunges', 20],
      ['Dumbbell_Squat', 'Wall balls', 15],
      ['Standing_Dumbbell_Press', 'Wall balls', 12],
    ]),
  },
];

/** shortcut: assumes a 6 min/km run; use the user's own pace once the app records one. */
export const sessionMinutes = (w: HyroxWorkout): number => estimatedMinutes(w.exercises) + (w.run ? w.exercises[0].sets * 6 : 0);

/** Next move in the round: fewest sets done first, ties in listed order. Null when all are done. */
export function nextMove(exercises: PlannedExercise[], done: (exerciseId: string) => number): string | null {
  const left = exercises.filter((e) => done(e.exerciseId) < e.sets);
  return left.length ? left.reduce((a, b) => (done(b.exerciseId) < done(a.exerciseId) ? b : a)).exerciseId : null;
}
