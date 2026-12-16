// Countdown phases for the rest timer and the interval timer. Pure helpers;
// the page ticks them with the clock.

/** A single rest countdown. */
export function restPhases(seconds) {
  return [{ type: 'rest', secs: seconds, round: 1, rounds: 1 }];
}

/** Work / rest rounds, with no rest after the last round. */
export function intervalPhases({ work, rest, rounds }) {
  const out = [];
  for (let r = 1; r <= rounds; r++) {
    out.push({ type: 'work', secs: work, round: r, rounds });
    if (rest > 0 && r < rounds) out.push({ type: 'rest', secs: rest, round: r, rounds });
  }
  return out;
}

export function totalSeconds(phases) {
  return phases.reduce((s, p) => s + p.secs, 0);
}

/**
 * Where the timer is after `elapsed` seconds:
 * { index, type, round, rounds, remaining } or null once finished.
 */
export function phaseAt(phases, elapsed) {
  let t = elapsed;
  for (let i = 0; i < phases.length; i++) {
    if (t < phases[i].secs) {
      const p = phases[i];
      return { index: i, type: p.type, round: p.round, rounds: p.rounds, remaining: Math.ceil(p.secs - t) };
    }
    t -= phases[i].secs;
  }
  return null;
}

export function formatClock(secs) {
  const s = Math.max(0, Math.round(secs));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
