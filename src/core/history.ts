// Undo and Redo for an editing session. Every staged change records the state
// before it. Typing into one field (the same key within JOIN_MS) is one step,
// not one per keystroke.

export type History<S> = {
  present: S;
  past: S[];
  future: S[];
  last?: { key: string; at: number };
};

export const JOIN_MS = 1000;
export const MAX_STEPS = 200;

export const startHistory = <S>(present: S): History<S> => ({ present, past: [], future: [] });

/** Records a change. A change equal to the present records nothing. */
export function record<S>(history: History<S>, next: S, key: string, now: number): History<S> {
  if (Object.is(next, history.present)) return history;
  const joins = history.last?.key === key && now - history.last.at <= JOIN_MS && history.past.length > 0;
  const past = joins ? history.past : [...history.past, history.present].slice(-MAX_STEPS);
  return { present: next, past, future: [], last: { key, at: now } };
}

export function undo<S>(history: History<S>): History<S> {
  if (!history.past.length) return history;
  return {
    present: history.past[history.past.length - 1]!,
    past: history.past.slice(0, -1),
    future: [history.present, ...history.future],
  };
}

export function redo<S>(history: History<S>): History<S> {
  if (!history.future.length) return history;
  const [next, ...future] = history.future;
  return { present: next!, past: [...history.past, history.present], future };
}
