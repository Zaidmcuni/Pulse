/**
 * Owner: Mohamed
 * Purpose: Me page health pieces: compact 120px Today ring, recent workout tiles,
 *          and the 2-column Progress / Training Log dashboard at /me/workouts.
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

const RING_SIZE_PX = 120;
const RING_STROKE_PX = 9;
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

/** Compact 120px Today ring and daily totals, housed in the Profile right telemetry rail. */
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
        <span className="progress-cell-session">
          <DanceCover title={title} artist={dance?.artist} coverUrl={dance?.coverUrl} size="sm" />
          <span className="health-workout-main">
            <strong className="health-workout-title">{title}</strong>
            <span className="health-workout-sub">
              <span className="health-muted">{formatWorkoutDate(workout.createdAtIso, now)}</span>
              {!workout.completed && <span className="health-tag health-ended-tag">Ended early</span>}
            </span>
          </span>
        </span>
        <span className="progress-cell-style">
          <span className="progress-style-text">{dance ? `${dance.genre} · ${dance.bpm} BPM` : "Dance"}</span>
          <IntensityChip workout={workout} />
        </span>
        <span className="progress-cell-num">{formatDanceLength(workout.durationSec)}</span>
        <span className="progress-cell-score">{workout.points.toLocaleString()} pts</span>
        <span className="progress-cell-num">{kcalLabel(workout)}</span>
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

/** Recent workouts card in the Profile main column. */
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
        <div className="health-empty-row">
          <p className="health-muted">No workouts yet. <Link to="/dances">Pick a dance to get started.</Link></p>
        </div>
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

/** /me/workouts (Progress tab): 2-column asymmetric training log (65% structured table + 35% weekly telemetry rail). */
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
    <section className="progress-dashboard" aria-label="All workouts">
      <header className="progress-header">
        <div className="progress-header-copy">
          <p className="progress-eyebrow">TRAINING LOG</p>
          <h1 className="health-summary-title">All workouts</h1>
        </div>
        <div className="progress-header-actions">
          <Link to="/me" className="btn btn-secondary">Profile</Link>
          <Link to="/badges" className="btn btn-secondary">Badges</Link>
          <Link to="/dances" className="btn btn-primary">New session</Link>
        </div>
      </header>

      <section className="card progress-log-card" aria-label="Session history">
        <div className="progress-log-head">
          <h2 className="health-summary-title">Session history</h2>
          <span className="health-tag">{workouts.length} {workouts.length === 1 ? "entry" : "entries"}</span>
        </div>

        <div className="progress-table-cols" aria-hidden="true">
          <span>Session</span>
          <span>Style / BPM</span>
          <span>Duration</span>
          <span>Score</span>
          <span>Kcal</span>
        </div>

        {workouts.length === 0 ? (
          <div className="progress-zero-state">
            <div className="progress-ghost-row" aria-hidden="true">
              <span className="progress-ghost-session">
                <span className="progress-ghost-thumb">♪</span>
                <span className="progress-ghost-title-col">
                  <strong>Tip Toe</strong>
                  <span>Sample session</span>
                </span>
              </span>
              <span className="progress-ghost-meta">Pop / R&amp;B · 98 BPM</span>
              <span className="progress-ghost-num">3:06</span>
              <span className="progress-ghost-num">840 pts</span>
              <span className="progress-ghost-num">42 kcal</span>
            </div>
            <div className="progress-zero-cta">
              <p className="health-muted">No workouts yet. Tracked songs appear here with duration, score, and effort zones.</p>
              <Link to="/dances" className="btn btn-primary">Start your first tracked song →</Link>
            </div>
          </div>
        ) : (
          <ul className="health-workouts">
            {workouts.map((w) => <WorkoutRow key={w.resultId} workout={w} now={now} />)}
          </ul>
        )}
      </section>

      <aside className="progress-telemetry-rail" aria-label="Weekly progress and totals">
        <WeeklyGoalCard results={results} hrMax={hrMax} now={now} />
        <dl className="card progress-totals-grid" aria-label="All-time totals">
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
      </aside>
    </section>
  );
}
