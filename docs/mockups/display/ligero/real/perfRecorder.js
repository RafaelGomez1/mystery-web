/**
 * Counts what the `?perf` readout shows. Pure bookkeeping over times it is given, so it is tested without a browser:
 * PerfProbe owns the clock, the frames and the keys.
 */
/** One frame of a 60 Hz screen: a longer gap between two frames is frames lost. */
const FRAME_MS = 1000 / 60;
const KEPT_KEYS = 200;
export class PerfRecorder {
    constructor() {
        this.runs = new Set();
        this.keys = {
            portrait: { count: 0, worst: 0, samples: [] },
            other: { count: 0, worst: 0, samples: [] },
        };
        this.spans = {};
    }
    get busy() {
        return this.runs.size > 0;
    }
    /** Starts a span at `now`; the function returned ends it, at the time it is given. */
    begin(name, now) {
        const run = { name, last: now, frames: 0, lost: 0, freeze: 0 };
        this.runs.add(run);
        return (end) => {
            if (!this.runs.delete(run))
                return;
            this.advance(run, end);
            const before = this.spans[name];
            const lost = run.frames + run.lost > 0 ? run.lost / (run.frames + run.lost) : 0;
            this.spans[name] = { count: (before?.count ?? 0) + 1, freeze: Math.max(before?.freeze ?? 0, run.freeze), lost: Math.max(before?.lost ?? 0, lost) };
        };
    }
    /** A frame was drawn. */
    frame(now) {
        for (const run of this.runs) {
            if (now <= run.last)
                continue;
            run.frames += 1;
            this.advance(run, now);
        }
    }
    advance(run, now) {
        const gap = now - run.last;
        if (gap <= 0)
            return;
        run.last = now;
        run.freeze = Math.max(run.freeze, gap);
        run.lost += Math.max(0, Math.round(gap / FRAME_MS) - 1);
    }
    key(kind, at, ms) {
        const keys = this.keys[kind];
        keys.count += 1;
        keys.worst = Math.max(keys.worst, ms);
        keys.samples.push({ at, ms });
        if (keys.samples.length > KEPT_KEYS)
            keys.samples.shift();
    }
    /** The browser's own figure for a key already counted. It includes the painting, so the longer of the two holds. */
    correctKey(at, ms) {
        for (const keys of Object.values(this.keys)) {
            const sample = keys.samples.find((s) => Math.abs(s.at - at) < 1);
            if (!sample)
                continue;
            sample.ms = Math.max(sample.ms, ms);
            keys.worst = Math.max(keys.worst, sample.ms);
            return true;
        }
        return false;
    }
    /** Forgets whatever is running. */
    drop() {
        this.runs.clear();
    }
    figures() {
        const keys = {};
        for (const kind of ['portrait', 'other']) {
            const { count, worst, samples } = this.keys[kind];
            if (count > 0)
                keys[kind] = { count, worst, median: samples.map((s) => s.ms).sort((a, b) => a - b)[Math.floor(samples.length / 2)] };
        }
        return { keys, spans: { ...this.spans } };
    }
}
