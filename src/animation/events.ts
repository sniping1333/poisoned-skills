/**
 * Semantic animation events. Components emit intent; registered choreographers respond.
 * Application state remains authoritative: handlers must read current state rather than trust
 * the payload alone, and every channel kills its previous timeline before starting a new one.
 */

export type AnimationEvent =
  | 'APP_INITIALIZED'
  | 'REVEAL_HOMEPAGE'
  | 'ENTER_FLASK_EXPLORATION'
  | 'EXIT_FLASK_EXPLORATION'
  | 'OPEN_DATASET'
  | 'SWITCH_DATASET'
  | 'RETURN_TO_OVERVIEW'
  | 'OPEN_INVESTIGATION'
  | 'SWITCH_RECORD'
  | 'CLOSE_INVESTIGATION'
  | 'EXPAND_INVESTIGATION'
  | 'UPDATE_FILTERS'
  | 'SHOW_ANALYTICS'
  | 'FOCUS_NETWORK_NODE'
  | 'RESET_NETWORK_VIEW'
  | 'SHOW_METHODOLOGY'
  | 'CHANGE_THEME';

type Handler = (payload?: unknown) => void;
const handlers = new Map<AnimationEvent, Set<Handler>>();

export function onAnimation(event: AnimationEvent, h: Handler): () => void {
  let set = handlers.get(event);
  if (!set) handlers.set(event, (set = new Set()));
  set.add(h);
  return () => set!.delete(h);
}

export function emitAnimation(event: AnimationEvent, payload?: unknown) {
  handlers.get(event)?.forEach((h) => h(payload));
}

/** Channel registry: one live timeline per channel, interrupted when superseded. */
const channels = new Map<string, gsap.core.Timeline | gsap.core.Tween>();

export function runOnChannel<T extends gsap.core.Timeline | gsap.core.Tween>(channel: string, create: () => T): T {
  const prev = channels.get(channel);
  if (prev) prev.kill();
  const tl = create();
  channels.set(channel, tl);
  // Chain rather than replace: callers often pass their own onComplete (e.g. navigate).
  const own = tl.eventCallback('onComplete') as ((...args: unknown[]) => void) | null;
  const ownParams = tl.vars.onCompleteParams as unknown[] | undefined;
  tl.eventCallback('onComplete', () => {
    if (channels.get(channel) === tl) channels.delete(channel);
    own?.apply(tl, ownParams ?? []);
  });
  return tl;
}

export function killChannel(channel: string) {
  channels.get(channel)?.kill();
  channels.delete(channel);
}

/**
 * Pending shared-layout state captured before a route change (GSAP Flip),
 * consumed by the destination view once it has rendered.
 */
let pendingFlip: { kind: 'open-dataset' | 'return-home' | 'switch-dataset'; state: Flip.FlipState; dataset?: string } | null = null;

export function setPendingFlip(v: typeof pendingFlip) {
  pendingFlip = v;
}
export function takePendingFlip(kind: NonNullable<typeof pendingFlip>['kind']) {
  if (pendingFlip?.kind !== kind) return null;
  const v = pendingFlip;
  pendingFlip = null;
  return v;
}
