/**
 * Owner: Mohamed
 * Purpose: Me page health pieces: Today ring (estimated calories vs a daily goal) inside the name card,
 *          recent workout tiles under it, and the Progress training log at /me/workouts.
 * FRs: FR-32, FR-41, FR-02
 * Privacy: only for the signed-in profile (never on /u/:id); never shows age, weight, HRmax or heart rate.
 */

import type { ReactElement } from "react";
import { Link } from "react-router-dom";
import { DanceCover } from "../components/DanceCover";
import { store } from "../data/store";
import { computeWeeklySummary } from "../data/weeklySummary";
import { maxHeartRate } from "../scoring/effort";
import { formatDanceLength } from "../screens/dance/GetReady";
import { WeeklyGoalCard } from "../screens/social/WeeklyGoalCard";
import { DAILY_KCAL_GOAL, formatWorkoutDate, recentWorkouts, todaySummary, type RecentWorkout, type TodaySummary } from "./healthSummaryLogic";
import { ZONE_LABELS } from "./intensity";
import "./health.css";

const RING_SIZE_PX = 124;
const RING_STROKE_PX = 10;
const RING_RADIUS_PX = (RING_SIZE_PX - RING_STROKE_PX) / 2;
const RING_CIRCUMFERENCE_PX = 2 * Math.PI * RING_RADIUS_PX;

export function TodayRing({ summary }: { summary: TodaySummary }): ReactElement {
  const center = RING_SIZE_PX / 2;
  const offset = RING_CIRCUMFERENCE_PX * (1 - summary.goalFraction);
  const done = summary.goalFraction === 1;
  return (
    <div className="health-ring">
      <svg width={RING_SIZE_PX} height={RING_SIZE_PX} viewBox={`0 0 ${RING_SIZE_PX} ${RING_SIZE_PX}`} aria-hidden="true">
        <circle className="health-ring-track" cx={center} cy={center} r={RING_RADIUS_PX} strokeWidth={RING_STROKE_PX} fill="none" />
        <circle
          className={`health-ring-progress${done ? " is-done" : ""}`}
          cx={center}
          cy={center}
          r={RING_RADIUS_PX}
          strokeWidth={RING_STROKE_PX}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={RING_CIRCUMFERENCE_PX}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${center} ${center})`}
        />
      </svg>
      <div className="health-ring-center">
        <span className="health-ring-value">{summary.kcal === null ? "--" : Math.round(summary.kcal)}</span>
        <span className="health-ring-goal">/ {DAILY_KCAL_GOAL} kcal</span>
      </div>
    </div>
  );
}

/** Today ring and totals, framed inside the Me page hero card. */
export function HealthToday(): ReactElement | null {
  const profile = store.getActiveProfile();
  if (!profile) return null;
  const now = new Date();
  const summary = todaySummary(store.listResults(profile.id), maxHeartRate(profile), now);
  const dateLabel = now.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  return (
    <section className="health-today" aria-label="Today">
      <TodayRing summary={summary} />
      <div className="health-today-stats">
        <p className="health-tag">{`Today · ${dateLabel}`}</p>
        <p className="health-today-stat">{`${summary.activeMinutes} active min · ${summary.dances} ${summary.dances === 1 ? "dance" : "dances"} today`}</p>
        {summary.goalFraction === 1 && <p className="health-today-goal">Daily goal reached!</p>}
        {summary.kcal === null && <p className="health-tag">Connect a watch to track calories.</p>}
        <p className="health-tag">Calories are estimated.</p>
      </div>
    </section>
  );
}

/** Square tiles shown in the Recent workouts row; more than this shows a "See all" tile. */
const RECENT_TILE_LIMIT = 5;

function kcalLabel(workout: RecentWorkout): string {
  return workout.kcal === null ? "--" : `${Math.round(workout.kcal)} kcal`;
}

function IntensityChip({ workout }: { workout: RecentWorkout }): ReactElement {
  return workout.intensity === null
    ? <span className="health-chip is-none">No watch</span>
    : <span className={`health-chip is-${workout.intensity}`}>{ZONE_LABELS[workout.intensity]}</span>;
}

function WorkoutRow({ workout, now }: { workout: RecentWorkout; now: Date }): ReactElement {
  const dance = store.getDance(workout.danceId);
  const title = dance?.title ?? workout.danceId;
  return (
    <li>
      <Link to={`/results/${workout.resultId}`} className="health-workout">
        <DanceCover title={title} artist={dance?.artist} coverUrl={dance?.coverUrl} size="sm" />
        <span className="health-workout-main">
          <strong className="health-workout-title">{title}</strong>
          <span className="health-workout-sub">
            <span className="health-muted">{formatWorkoutDate(workout.createdAtIso, now)}</span>
            {!workout.completed && <span className="health-tag health-ended-tag">Ended early</span>}
          </span>
        </span>
        <span className="health-workout-stats">
          <span className="health-workout-figures">
            <span>{formatDanceLength(workout.durationSec)}</span>
            <span className="health-muted">·</span>
            <span>{kcalLabel(workout)}</span>
          </span>
          <IntensityChip workout={workout} />
        </span>
      </Link>
    </li>
  );
}

export function WorkoutTile({ workout, now }: { workout: RecentWorkout; now: Date }): ReactElement {
  const dance = store.getDance(workout.danceId);
  const title = dance?.title ?? workout.danceId;
  return (
    <li>
      <Link to={`/results/${workout.resultId}`} className="health-tile">
        <span className="health-tile-top">
          <DanceCover title={title} artist={dance?.artist} coverUrl={dance?.coverUrl} size="sm" />
          <span className="health-tile-points" aria-label={`${workout.points} points earned`}>+{workout.points} pts</span>
        </span>
        <strong className="health-workout-title">{title}</strong>
        <span className="health-tag">{formatWorkoutDate(workout.createdAtIso, now)}</span>
        <span className="health-tile-stats">{`${formatDanceLength(workout.durationSec)} · ${kcalLabel(workout)}`}</span>
        {!workout.completed && <span className="health-tag">Ended early</span>}
      </Link>
    </li>
  );
}

/** Recent workouts card under the Me page weekly summary. */
export function RecentWorkouts(): ReactElement | null {
  const profile = store.getActiveProfile();
  if (!profile) return null;
  const now = new Date();
  const results = store.listResults(profile.id);
  const workouts = recentWorkouts(results, maxHeartRate(profile), RECENT_TILE_LIMIT);
  const hasMore = results.length > RECENT_TILE_LIMIT;
  return (
    <section className="card health-recent" aria-label="Recent workouts">
      <div className="health-section-head">
        <h2 className="health-summary-title">Recent workouts</h2>
        {hasMore && <Link to="/me/workouts" className="health-section-link">Full log →</Link>}
      </div>
      {workouts.length === 0 ? (
        <p className="health-muted">No workouts yet. <Link to="/dances">Pick a dance to get started.</Link></p>
      ) : (
        <ul className="health-tiles">
          {workouts.map((w) => <WorkoutTile key={w.resultId} workout={w} now={now} />)}
          {hasMore && (
            <li>
              <Link to="/me/workouts" className="health-tile health-tile-more" aria-label="See all workouts">
                <span className="health-tile-dots" aria-hidden="true">…</span>
                <span className="health-tag">See all</span>
              </Link>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

/** /me/workouts (Progress tab): training telemetry overview, weekly cadence, and full workout history. */
export function WorkoutHistory(): ReactElement | null {
  const profile = store.getActiveProfile();
  if (!profile) return null;
  const now = new Date();
  const results = store.listResults(profile.id);
  const hrMax = maxHeartRate(profile);
  const workouts = recentWorkouts(results, hrMax, results.length);
  const week = computeWeeklySummary(results, now);
  const completed = results.filter((r) => r.completed);
  const totalPoints = completed.reduce((sum, r) => sum + r.totalPoints, 0);
  const totalDurationSec = results.reduce((sum, r) => sum + r.durationSec, 0);

  return (
    <section className="progress-page" aria-label="All workouts">
      <header className="progress-header">
        <div className="progress-header-copy">
          <Link to="/me" className="progress-back">← Back to Me</Link>
          <p className="progress-eyebrow">TRAINING LOG</p>
          <h1 className="health-summary-title">All workouts</h1>
        </div>
        <div className="progress-header-actions">
          <Link to="/badges" className="btn btn-secondary">Badges</Link>
          <Link to="/dances" className="btn btn-primary">New session</Link>
        </div>
      </header>

      {workouts.length > 0 && (
        <dl className="card progress-telemetry" aria-label="Training totals">
          <div>
            <dt>Sessions</dt>
            <dd>{workouts.length}</dd>
          </div>
          <div>
            <dt>Total time</dt>
            <dd>{formatDanceLength(totalDurationSec)}</dd>
          </div>
          <div>
            <dt>Total points</dt>
            <dd>{totalPoints.toLocaleString()}</dd>
          </div>
          <div>
            <dt>Day streak</dt>
            <dd>{week.streakDays}d</dd>
          </div>
        </dl>
      )}

      <WeeklyGoalCard results={results} hrMax={hrMax} now={now} />

      <section className="card health-recent" aria-label="Session history">
        <div className="health-section-head">
          <h2 className="health-summary-title">Session history</h2>
          <span className="health-tag">{workouts.length} {workouts.length === 1 ? "entry" : "entries"}</span>
        </div>
        {workouts.length === 0 ? (
          <p className="health-muted">No workouts yet. <Link to="/dances">Pick a dance to get started.</Link></p>
        ) : (
          <ul className="health-workouts">
            {workouts.map((w) => <WorkoutRow key={w.resultId} workout={w} now={now} />)}
          </ul>
        )}
      </section>
    </section>
  );
}
