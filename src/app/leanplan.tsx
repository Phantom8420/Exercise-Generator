import { useState } from 'react';
import { View } from 'react-native';
import { getSetting, setSetting } from '../db/repo/core';
import { addDays, daysBetween, today, weekdayOf } from '../domain/dates';
import { buildPlan, cardioLabel, EXTRA_CARDIO_MIN, PLAN_DAYS, WEEKLY_CARDIO_CAP, type CardioStatus, type Mark, type PlanDay } from '../domain/leanplan';
import { fmtDate } from '../ui/format';
import { Button, Card, Chips, Gate, ProgressBar, Row, Screen, Tag, Txt } from '../ui/kit';
import { space, useTheme } from '../ui/theme';
import { useData, useWrite } from '../ui/useData';

const START = 'leanplan.start';
const MARKS = 'leanplan.marks';
const LETTER = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

interface Saved {
  start: string | null;
  marks: Record<string, Mark>;
}

const load = async (db: Parameters<typeof getSetting>[0]): Promise<Saved> => ({
  start: await getSetting(db, START),
  marks: JSON.parse((await getSetting(db, MARKS)) ?? '{}'),
});

export default function LeanPlan() {
  const state = useData(load);
  return (
    <Screen back title="90-day lean plan">
      <Gate state={state}>{(s) => (s.start ? <Plan start={s.start} marks={s.marks} /> : <Intro />)}</Gate>
    </Screen>
  );
}

function Intro() {
  const write = useWrite();
  return (
    <Card style={{ gap: space.m }}>
      <Txt v="heading">Lift, fight, cardio, rest</Txt>
      <Txt color="muted">
        Three full-body lifts, MMA twice, one easy cardio session and a full rest on Sunday. Mark a day missed and the plan moves it to the next day that can take it. Nothing is doubled up, and Sunday stays empty.
      </Txt>
      <Button title="Start today" onPress={() => write((db) => setSetting(db, START, today()))} />
    </Card>
  );
}

function Plan({ start, marks }: { start: string; marks: Record<string, Mark> }) {
  const write = useWrite();
  const now = today();
  const first = addDays(start, -weekdayOf(start)); // whole Mon-Sun weeks
  const days = buildPlan(first, addDays(start, PLAN_DAYS + 13), marks);
  const dayNo = Math.min(PLAN_DAYS, daysBetween(start, now) + 1);
  const [wk, setWk] = useState(Math.max(0, Math.floor(daysBetween(first, now) / 7)));
  const firstIdx = wk * 7;
  const week = days.slice(firstIdx, firstIdx + 7);
  const todayPlan = days[daysBetween(first, now)];

  const mark = (date: string, m: Mark | undefined) => {
    const next = { ...marks };
    if (m) next[date] = m;
    else delete next[date];
    return write((db) => setSetting(db, MARKS, JSON.stringify(next)));
  };

  return (
    <>
      <Card tone="invert" style={{ paddingVertical: space.xl, paddingHorizontal: 0 }}>
        <View style={{ paddingHorizontal: space.xl, gap: space.s }}>
        <Txt v="label" color="onInvert" style={{ opacity: 0.7 }}>Day {Math.max(1, dayNo)} of {PLAN_DAYS}</Txt>
        <Txt v="heading" color="onInvert">{todayPlan ? todayLine(todayPlan) : 'Plan finished'}</Txt>
        {todayPlan && <Txt color="onInvert">{cardioLabel(todayPlan.cardio)}{todayPlan.cardio === 'ok' ? `: an easy ${EXTRA_CARDIO_MIN} minutes after lifting is fine` : ''}</Txt>}
        <ProgressBar pct={Math.max(0, dayNo) / PLAN_DAYS} />
        </View>
      </Card>

      <Card style={{ gap: space.s }}>
        <Txt v="heading">Cardio days this week</Txt>
        <Row gap={space.xs}>
          {week.map((d) => (
            <View key={d.date} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
              <Txt v="caption" color="muted">{LETTER[weekdayOf(d.date)]}</Txt>
              <Dot status={d.cardio} />
            </View>
          ))}
        </Row>
        <Txt v="caption" color="muted">
          Filled is a planned session. Ringed days can take the one spare easy session, so pick one. Empty is steps only. The cap is {WEEKLY_CARDIO_CAP} sessions a week, because more costs muscle on a low intake.
        </Txt>
      </Card>

      <Row style={{ justifyContent: 'space-between' }}>
        <Button small kind="ghost" title="Earlier" disabled={wk <= 0} onPress={() => setWk(wk - 1)} />
        <Txt v="label">Week {wk + 1}</Txt>
        <Button small kind="ghost" title="Later" disabled={firstIdx + 14 > days.length} onPress={() => setWk(wk + 1)} />
      </Row>

      {week.map((d) => {
        const past = d.date <= now && d.date >= start;
        return (
          <Card key={d.date} style={{ gap: space.s, opacity: d.date < start || (d.date < now && d.mark === 'done') ? 0.6 : 1 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Txt v="heading">{fmtDate(d.date)}{d.date === now ? ' · today' : ''}</Txt>
              <Tag label={cardioLabel(d.cardio)} strong={d.cardio === 'planned'} outline={d.cardio === 'ok'} />
            </Row>
            {d.slots.map((s, i) => (
              <Txt key={i}>
                {s.title}{s.minutes ? `, ${s.minutes} min` : ''}{s.from ? ` (moved from ${s.from})` : ''}
              </Txt>
            ))}
            {d.notes.map((n, i) => <Txt key={i} v="caption" color="muted">{n}</Txt>)}
            {past && d.slots.some((s) => s.kind !== 'rest') && (
              <Chips>
                <Button small kind={d.mark === 'done' ? 'primary' : 'secondary'} title="Done" onPress={() => mark(d.date, d.mark === 'done' ? undefined : 'done')} />
                <Button small kind={d.mark === 'missed' ? 'primary' : 'secondary'} title="Missed" onPress={() => mark(d.date, d.mark === 'missed' ? undefined : 'missed')} />
              </Chips>
            )}
          </Card>
        );
      })}
    </>
  );
}

const todayLine = (d: PlanDay) => d.slots.map((s) => s.title).join(' + ');

function Dot({ status }: { status: CardioStatus }) {
  const { c } = useTheme();
  const filled = status === 'planned';
  return (
    <View
      style={{
        width: 22,
        height: 22,
        borderRadius: 11,
        borderWidth: status === 'walk' ? 1 : 2,
        borderColor: status === 'walk' ? c.muted : c.accent,
        backgroundColor: filled ? c.accent : 'transparent',
      }}
    />
  );
}
