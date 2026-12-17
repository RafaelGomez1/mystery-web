const nothing = () => { };
let listener = null;
/** The readout, while it is mounted. */
export function listen(begin) {
    listener = begin;
}
/** An animation starts; call what it returns when it ends (more than once does no harm). */
export const beginSpan = (name) => listener?.(name) ?? nothing;
/** Runs `job` as a span, however it ends. */
export async function measured(name, job) {
    const end = beginSpan(name);
    try {
        return await job();
    }
    finally {
        end();
    }
}
