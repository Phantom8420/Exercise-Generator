import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { exercisesById } from '../db/repo/exercises';
import { HYROX_WORKOUTS, sessionMinutes, STATIONS, type HyroxWorkout } from '../domain/hyrox';
import { Button, Card, Chip, Chips, Divider, Gate, ListRow, Row, Screen, Tag, Txt } from '../ui/kit';
import { space } from '../ui/theme';
import { useData } from '../ui/useData';

const FILTERS: { label: string; match: (w: HyroxWorkout) => boolean }[] = [
  { label: 'All', match: () => true },
  { label: 'With running', match: (w) => w.run },
  { label: 'No kit', match: (w) => w.kit === 'none' },
  { label: 'No jumping', match: (w) => w.quiet },
  { label: 'Band', match: (w) => w.kit === 'bands' },
  { label: 'Dumbbells', match: (w) => w.kit === 'dumbbell' },
];
const KIT = { none: 'No kit', bands: 'Band', dumbbell: 'Dumbbells' };

/** Stations a session trains, listed in race order. */
const trains = (w: HyroxWorkout) => STATIONS.filter((s) => w.exercises.some((e) => e.station === s)).join(', ');

export default function Hyrox() {
  const [filter, setFilter] = useState(FILTERS[0]);
  const [open, setOpen] = useState<string | null>(null);
  const state = useData((db) => exercisesById(db, HYROX_WORKOUTS.flatMap((w) => w.exercises.map((e) => e.exerciseId))));

  return (
    <Screen back title="HYROX anywhere">
      <Txt color="muted">
        The race is eight 1 km runs, each followed by a station. These sessions train the stations without the race kit. The moves are stand-ins, so still practise on a real sled and erg when you can.
      </Txt>
      <Chips>
        {FILTERS.map((f) => (
          <Chip key={f.label} label={f.label} on={filter.label === f.label} onPress={() => setFilter(f)} />
        ))}
      </Chips>
      <Gate state={state}>
        {(byId) => (
          <>
            {HYROX_WORKOUTS.filter(filter.match).map((w) => (
              <Card key={w.id} style={{ gap: space.m }}>
                <View style={{ gap: 4 }}>
                  <Txt v="heading">{w.name}</Txt>
                  <Txt color="muted">{w.blurb}</Txt>
                </View>
                <Chips>
                  <Tag strong label={`About ${sessionMinutes(w)} min`} />
                  <Tag label={w.run ? `${w.exercises[0].sets} × 1 km run` : `${w.exercises[0].sets} rounds`} />
                  <Tag label={w.level === 'beginner' ? 'Beginner' : 'Intermediate'} />
                  <Tag label={KIT[w.kit]} />
                  {!w.quiet && <Tag label="Jumping" />}
                </Chips>
                <Txt v="caption" color="muted">Trains {trains(w)}</Txt>
                {open === w.id && (
                  <View>
                    {w.exercises.map((e, i) => (
                      <View key={e.exerciseId}>
                        {i > 0 && <Divider />}
                        <ListRow
                          title={byId.get(e.exerciseId)?.name ?? e.exerciseId}
                          subtitle={`${e.repMax} reps · ${e.station ? `for ${e.station}` : 'core support'}`}
                          onPress={() => router.push(`/exercise/${encodeURIComponent(e.exerciseId)}`)}
                        />
                      </View>
                    ))}
                  </View>
                )}
                <Row gap={space.s}>
                  <Button small title="Start" icon="play" style={{ flex: 1 }} onPress={() => router.push(`/workout?preset=${w.id}`)} />
                  <Button
                    small
                    kind="secondary"
                    style={{ flex: 1 }}
                    title={open === w.id ? 'Hide moves' : `${w.exercises.length} moves`}
                    onPress={() => setOpen(open === w.id ? null : w.id)}
                  />
                </Row>
              </Card>
            ))}
          </>
        )}
      </Gate>
    </Screen>
  );
}
