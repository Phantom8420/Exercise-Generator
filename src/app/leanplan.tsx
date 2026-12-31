import { useState } from 'react';
import { View } from 'react-native';
import { addBodyMetric, getSetting, listBodyMetrics, setSetting } from '../db/repo/core';
import { addDays, daysBetween, today, weekdayOf } from '../domain/dates';
import { BENCH_DAYS, benchVerdict, buildPlan, cardioLabel, expectedWeightKg, EXTRA_CARDIO_MIN, fmtTime, MAX_WEEKLY_LOSS_KG, parseTime, PLAN_DAYS, RUNGS, TRIPWIRES, WEEKLY_CARDIO_CAP, weeklyChangeKg, type Bench, type CardioStatus, type Mark, type PlanDay } from '../domain/leanplan';
import { fmtDate } from '../ui/format';
import { Button, Card, Chips, Field, Gate, ProgressBar, Row, Screen, Segmented, Tag, Txt } from '../ui/kit';
import { space, useTheme } from '../ui/theme';
import { useData, useWrite } from '../ui/useData';

const START = 'leanplan.start';
const MARKS = 'leanplan.marks';
const LETTER = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const RUNG = 'leanplan.rung';
const BENCH = 'leanplan.bench';

interface Saved {
  start: string | null;
  marks: Record<string, Mark>;
  rung: number;
  bench: Bench[];
  weights: { date: string; kg: number }[];
}

const load = async (db: Parameters<typeof getSetting>[0]): Promise<Saved> => ({
  start: await getSetting(db, START),
  marks: JSON.parse((await getSetting(db, MARKS)) ?? '{}'),
  rung: Number((await getSetting(db, RUNG)) ?? 0),
  bench: JSON.parse((await getSetting(db, BENCH)) ?? '[]'),
  weights: (await listBodyMetrics(db)).flatMap((m) => (m.weightKg != null ? [{ date: m.measuredOn, kg: m.weightKg }] : [])),
});

export default function LeanPlan() {
  const state = useData(load);
  return (
    <Screen back title="90-day lean plan">
      <Gate state={state}>{(s) => (s.start ? <Plan start={s.start} marks={s.marks} rung={s.rung} bench={s.bench} weights={s.weights} /> : <Intro />)}</Gate>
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

function Plan({ start, marks, rung, bench, weights }: Omit<Saved, 'start'> & { start: string }) {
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

      <Food rung={rung} />
      <Weight start={start} weights={weights} now={now} />
      <Benchmark start={start} bench={bench} now={now} />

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

function Food({ rung }: { rung: number }) {
  const write = useWrite();
  const r = RUNGS[Math.min(rung, RUNGS.length - 1)];
  return (
    <Card style={{ gap: space.s }}>
      <Txt v="heading">Food: rung {rung}</Txt>
      <Txt>{r.kcal} kcal, {r.protein} g protein</Txt>
      <Txt color="muted">{r.add}</Txt>
      <Segmented
        label="Food rung"
        value={rung}
        options={RUNGS.map((_, i) => ({ value: i, label: String(i) }))}
        onChange={(v) => write((db) => setSetting(db, RUNG, String(v)))}
      />
      <Txt v="caption" color="muted">Step up for 7 days if any of these shows up, then retest:</Txt>
      {TRIPWIRES.map((t) => <Txt key={t} v="caption" color="muted">{t}</Txt>)}
    </Card>
  );
}

function Weight({ start, weights, now }: { start: string; weights: Saved['weights']; now: string }) {
  const write = useWrite();
  const [kg, setKg] = useState('');
  const base = weights.find((w) => w.date >= start) ?? weights[0];
  const last = weights[weights.length - 1];
  const dayNo = daysBetween(start, now) + 1;
  const wk = weeklyChangeKg(weights, now);
  const fast = wk != null && wk < -MAX_WEEKLY_LOSS_KG;
  const v = parseFloat(kg.replace(',', '.'));
  return (
    <Card style={{ gap: space.s }}>
      <Txt v="heading">Weight</Txt>
      {last && base ? (
        <>
          <Txt>{last.kg} kg now. Expected about {expectedWeightKg(base.kg, dayNo).toFixed(1)} kg by day {Math.max(1, dayNo)}.</Txt>
          {wk != null && <Txt color={fast ? 'danger' : 'muted'}>{wk.toFixed(1)} kg this week{fast ? `. Faster than ${MAX_WEEKLY_LOSS_KG} kg is muscle going, so move up a food rung.` : '.'}</Txt>}
        </>
      ) : (
        <Txt color="muted">Log your weight each morning. The first entry sets the baseline.</Txt>
      )}
      <Row gap={space.s}>
        <Field label="Today" suffix="kg" keyboardType="decimal-pad" value={kg} onChangeText={setKg} style={{ flex: 1 }} />
        <Button small title="Log" disabled={!(v > 20 && v < 300)} onPress={() => write((db) => addBodyMetric(db, { measuredOn: now, weightKg: v, waistCm: null, neckCm: null, hipCm: null, bodyFatPct: null, bodyFatSource: null })).then(() => setKg(''))} />
      </Row>
    </Card>
  );
}

function Benchmark({ start, bench, now }: { start: string; bench: Bench[]; now: string }) {
  const write = useWrite();
  const [time, setTime] = useState('');
  const [hr, setHr] = useState('');
  const base = bench[0];
  const due = BENCH_DAYS.map((d) => addDays(start, d)).filter((d) => d <= now && !bench.some((b) => b.date >= d)).length > 0;
  const secs = parseTime(time);
  const rest = hr ? parseInt(hr, 10) : null;
  const log = () => write((db) => setSetting(db, BENCH, JSON.stringify([...bench, { date: now, seconds: secs!, restHr: rest }]))).then(() => { setTime(''); setHr(''); });
  return (
    <Card style={{ gap: space.s }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="heading">5 km benchmark</Txt>
        {due && <Tag label="Test due" strong />}
      </Row>
      <Txt v="caption" color="muted">Days 1, 29, 57 and 85. Run it fed at an easy-hard effort, with the same route each time. Note your resting heart rate on waking.</Txt>
      {bench.map((b, i) => {
        const vd = i > 0 ? benchVerdict(base, b) : null;
        return (
          <View key={b.date + i} style={{ gap: 2 }}>
            <Txt>{fmtDate(b.date)}: {fmtTime(b.seconds)}{b.restHr ? `, resting ${b.restHr}` : ''}{i === 0 ? ' (baseline)' : ''}</Txt>
            {vd && <Txt v="caption" color={vd.level === 'ok' ? 'muted' : 'danger'}>{vd.text}</Txt>}
          </View>
        );
      })}
      <Row gap={space.s}>
        <Field label="5 km time" placeholder="27:30" value={time} onChangeText={setTime} style={{ flex: 1 }} />
        <Field label="Resting HR" suffix="bpm" keyboardType="number-pad" value={hr} onChangeText={setHr} style={{ flex: 1 }} />
      </Row>
      <Button small title="Log test" disabled={secs == null} onPress={log} />
    </Card>
  );
}
