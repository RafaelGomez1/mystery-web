import { useEffect, useEffectEvent, useLayoutEffect } from './react.js';
import { EASE, frames, play, settle, sleep } from './motion.js';
/**
 * The teletype's choreography, shared by the Display's arrival and the Detective's join: Central's message prints a
 * line at a time, is torn off, and the values that matter lift off the paper and fly to their places on the page
 * underneath. Plain DOM over the parts `Teletype` draws, cancelled with an AbortSignal; it runs on timers alone where
 * the Web Animations API is missing, as in tests.
 */
/** Typing speed of the teleprinter, per character. */
const CHAR_MS = 6;
/** A slow line's value is keyed out letter by letter, after a beat: the one thing the message is for. */
const SLOW_CHAR_MS = 35;
const SLOW_BEAT_MS = 120;
const SLOW_HOLD_MS = 150;
/** The teletype's parts inside its root, for the page's choreography (`printLines`, `tearOff`, `flyValues`). */
export function teletypeParts(root) {
    const part = (name) => root.current?.querySelector(`.teletype__${name}`) ?? null;
    return { desk: part('desk'), machine: part('machine'), sheet: part('sheet'), layer: part('layer') };
}
/** Keys the browser keeps for itself: shortcuts (reload, close the tab) still work over the teletype. */
const isBrowserKey = (e) => e.metaKey || e.ctrlKey || e.altKey || /^F\d+$/.test(e.key);
/**
 * While the teletype is up the message plays to its end: keys, taps and clicks are dropped before they reach the page
 * it covers, where a key would act unseen. Presses do not take focus from where it rests either.
 */
export function useInputBlock(active) {
    useEffect(() => {
        if (!active)
            return;
        const drop = (event) => {
            if (event instanceof KeyboardEvent && isBrowserKey(event))
                return;
            event.preventDefault();
            event.stopImmediatePropagation();
        };
        const types = ['keydown', 'pointerdown', 'mousedown', 'click'];
        for (const type of types)
            window.addEventListener(type, drop, true);
        return () => {
            for (const type of types)
                window.removeEventListener(type, drop, true);
        };
    }, [active]);
}
/** A label and its dot leader, padded so every value starts in the same column (labels up to 8 letters). */
export const pad = (label) => `${label} ${'.'.repeat(Math.max(2, 10 - label.length))} `;
/** Waits until `ready()` holds, the job is cancelled, or `timeout` passes. Resolves with whether it holds. */
export async function until(ready, signal, timeout = Infinity) {
    const start = Date.now();
    while (!ready() && !signal.aborted && Date.now() - start < timeout)
        await sleep(50, signal);
    return ready();
}
const lineEl = (sheet, id) => sheet?.querySelector(`[data-line="${id}"]`) ?? null;
/** Prints the message, a line at a time; each new line feeds the paper up. */
export async function printLines(sheet, order, options, signal) {
    const { pending, readyMs = 0, slow, cue } = options;
    for (const id of order) {
        if (signal.aborted)
            return;
        if (pending?.has(id))
            await until(() => Boolean(lineEl(sheet, id)), signal, readyMs);
        const el = lineEl(sheet, id);
        if (!el)
            continue;
        const isSlow = slow?.has(id) ?? false;
        if (isSlow)
            await sleep(SLOW_BEAT_MS, signal);
        if (signal.aborted)
            return;
        el.style.display = 'grid';
        const chars = Math.max(1, (el.textContent ?? '').length);
        const value = el.querySelector('.teletype__value')?.textContent?.length ?? 0;
        const ms = id === 'rule' ? 120 : isSlow ? (chars - value) * CHAR_MS + value * SLOW_CHAR_MS : chars * CHAR_MS;
        void play(sheet, [{ translate: '0 1.55em' }, { translate: '0 0' }], { duration: 90, easing: 'ease-out', fill: 'none' }, signal);
        cue?.('teletype', ms / 1000);
        await play(el, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: ms, easing: `steps(${chars}, end)`, fill: 'both' }, signal);
        await sleep(isSlow ? SLOW_HOLD_MS : 40, signal);
    }
}
/** Reduced motion: the whole message, already printed and torn off (waiting up to `readyMs` for its data lines). */
export async function showPrinted(sheet, order, options, signal) {
    const { pending, readyMs = 0 } = options;
    await until(() => order.every((id) => !pending?.has(id) || lineEl(sheet, id)), signal, readyMs);
    for (const id of order)
        lineEl(sheet, id)?.style.setProperty('display', 'grid');
    if (sheet)
        sheet.dataset.torn = '';
}
/** Torn off along the platen. */
export async function tearOff(sheet, signal, cue) {
    await sleep(250, signal);
    if (signal.aborted)
        return;
    cue?.('tear');
    if (sheet)
        sheet.dataset.torn = '';
    await play(sheet, [{ transform: 'none' }, { transform: 'translateY(-2rem) rotate(-1.2deg)' }], { duration: 260 }, signal);
}
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
/**
 * The flight off the paper. The printer underlines the values; each flyer is set in its target's own type at the
 * target's size and starts scaled down onto the printed value; as it lifts, the typewriter face crossfades into the
 * target's face and turns brass, and it lands at scale 1 exactly where the target's text sits, which then shows. Meanwhile
 * the page comes up behind and the printer drops away.
 */
export async function flyValues(parts, options, signal) {
    const { sheet, layer, desk, machine } = parts;
    const values = [...(sheet?.querySelectorAll('.teletype__value[data-key]') ?? [])];
    const pairs = values
        .map((value) => ({ value, target: options.target(value.dataset.key ?? '') }))
        .filter((p) => Boolean(p.target && p.target.getBoundingClientRect().width > 0));
    const FLIGHT = 900;
    const stagger = (i) => i * 0.06;
    signal.addEventListener('abort', () => pairs.forEach(({ target }) => settle(target)), { once: true });
    // These are the lines that matter: the printer underlines them.
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--c-stamp-ink').trim() || 'currentColor';
    values.forEach((v) => void play(v, [{ boxShadow: 'inset 0 -0.14em 0 transparent' }, { boxShadow: `inset 0 -0.14em 0 ${ink}` }], { duration: 220 }, signal));
    await sleep(450, signal);
    if (signal.aborted)
        return;
    // The page's own text stays hidden until its flyer is about to land on it, then takes over from it.
    pairs.forEach(({ target }, i) => {
        const land = Math.min(0.98, stagger(i) + 0.75 * (1 - 0.12));
        void play(target, [{ opacity: 0 }, { opacity: 0, offset: land }, { opacity: 1 }], { duration: FLIGHT, easing: 'linear' }, signal);
    });
    const flyers = pairs.map(({ value, target }) => {
        const from = value.getBoundingClientRect();
        const to = target.getBoundingClientRect();
        const vs = getComputedStyle(value);
        const ts = getComputedStyle(target);
        const el = document.createElement('span');
        el.className = 'teletype__flyer';
        el.style.left = `${from.left}px`;
        el.style.top = `${from.top + from.height / 2}px`;
        el.style.fontSize = ts.fontSize;
        const paper = document.createElement('i');
        paper.textContent = value.textContent;
        paper.style.fontFamily = vs.fontFamily;
        paper.style.fontWeight = vs.fontWeight;
        const page = document.createElement('i');
        page.textContent = target.textContent;
        page.style.fontFamily = ts.fontFamily;
        page.style.fontWeight = ts.fontWeight;
        page.style.letterSpacing = ts.letterSpacing;
        page.style.opacity = '0';
        el.append(paper, page);
        layer?.append(el);
        value.style.visibility = 'hidden';
        const s0 = (parseFloat(vs.fontSize) || 16) / (parseFloat(ts.fontSize) || 16);
        return { el, paper, page, from, to, s0, inked: vs.color };
    });
    options.cue?.('paper');
    void play(options.reveal, [{ opacity: 0, translate: '0 0.75rem' }, { opacity: 1, translate: '0 0' }], { duration: FLIGHT * 0.7, delay: FLIGHT * 0.3 }, signal);
    void play(desk, [{ opacity: 1 }, { opacity: 0 }], { duration: FLIGHT * 0.6, easing: EASE }, signal);
    void play(machine, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(70vh)', opacity: 0 }], { duration: FLIGHT, easing: 'cubic-bezier(0.5, 0, 0.6, 1)' }, signal);
    await frames(FLIGHT, signal, (t) => {
        flyers.forEach(({ el, paper, page, from, to, s0, inked }, i) => {
            const k = easeInOut(clamp01((t - stagger(i)) / (1 - 0.12)));
            const dx = (to.left - from.left) * k;
            const dy = (to.top + to.height / 2 - (from.top + from.height / 2)) * k;
            el.style.transform = `translate(${dx}px, ${dy}px) translateY(-50%) scale(${s0 + (1 - s0) * k})`;
            const swap = easeOut(clamp01((k - 0.08) / 0.3));
            paper.style.opacity = String(1 - swap);
            page.style.opacity = String(swap);
            el.style.color = k < 0.08 ? inked : 'var(--c-brass)';
            el.style.opacity = String(1 - clamp01((k - 0.85) / 0.15));
        });
    });
    for (const f of flyers)
        f.el.remove();
    await sleep(250, signal);
}
