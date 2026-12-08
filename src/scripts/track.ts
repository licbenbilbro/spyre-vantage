/**
 * First-party engagement tracking (PRD § Member engagement tracking, ET-1).
 * Events are queued and sent in batches, with sendBeacon on page exit, so tracking never
 * blocks the reader. The endpoint comes from the page's data-track-endpoint (/api/events);
 * without one, events stay in window.__vcEvents for debugging.
 * Every event carries props.view, one ID per page load, so the database can add up active
 * time per visit.
 */
import type { EventName } from '../lib/interest';
export type { EventName };

export interface TrackedEvent {
  name: EventName;
  offer: string;
  session: string;
  at: string;
  props: Record<string, unknown>;
}

declare global {
  interface Window {
    __vcEvents?: TrackedEvent[];
    __vcTrackEndpoint?: string;
  }
}

const queue: TrackedEvent[] = [];
const sessionId = (() => {
  try {
    const k = 'vc.session';
    let s = sessionStorage.getItem(k);
    if (!s) sessionStorage.setItem(k, (s = crypto.randomUUID()));
    return s;
  } catch {
    return 'no-session';
  }
})();
const viewId = (() => {
  try {
    return crypto.randomUUID().slice(0, 8);
  } catch {
    return String(Date.now());
  }
})();
let offerSlug = document.body.dataset.offer ?? '';
let timer: number | undefined;

function flush(useBeacon = false) {
  if (!queue.length) return;
  const batch = queue.splice(0);
  const endpoint = window.__vcTrackEndpoint ?? document.querySelector<HTMLElement>('[data-track-endpoint]')?.dataset.trackEndpoint;
  if (endpoint) {
    // The server accepts up to 50 events per request.
    for (let i = 0; i < batch.length; i += 50) {
      const body = JSON.stringify({ events: batch.slice(i, i + 50) });
      if (useBeacon && navigator.sendBeacon) navigator.sendBeacon(endpoint, new Blob([body], { type: 'application/json' }));
      else fetch(endpoint, { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true, credentials: 'same-origin' }).catch(() => {});
    }
    return;
  }
  (window.__vcEvents ??= []).push(...batch);
  for (const e of batch) console.debug('[track]', e.name, e.props);
}

export function track(name: EventName, props: Record<string, unknown> = {}) {
  queue.push({ name, offer: offerSlug, session: sessionId, at: new Date().toISOString(), props: { ...props, view: viewId } });
  window.clearTimeout(timer);
  timer = window.setTimeout(() => flush(), 2000);
}

export function setOffer(slug: string) {
  offerSlug = slug;
}

/** Active time: seconds the tab was visible and the reader interacted in the last 30 s. */
export function startViewTracking(referrer: string) {
  const device = matchMedia('(max-width: 899px)').matches ? 'mobile' : 'desktop';
  track('offer_view_start', { referrer, device });
  let active = 0;
  let lastInput = Date.now();
  let maxScroll = 0;
  for (const ev of ['pointerdown', 'keydown', 'scroll', 'pointermove', 'touchstart']) {
    addEventListener(ev, () => (lastInput = Date.now()), { passive: true });
  }
  addEventListener('scroll', () => {
    const h = document.documentElement;
    const pct = Math.round(((h.scrollTop + innerHeight) / h.scrollHeight) * 100);
    if (pct > maxScroll) maxScroll = Math.min(100, pct);
  }, { passive: true });
  window.setInterval(() => {
    if (document.visibilityState === 'visible' && Date.now() - lastInput < 30_000) active++;
  }, 1000);
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    track('offer_view_end', { activeSeconds: active, maxScrollPct: maxScroll });
    flush(true);
  };
  addEventListener('pagehide', end);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      track('offer_view_end', { activeSeconds: active, maxScrollPct: maxScroll, partial: true });
      flush(true);
    }
  });
}

/** section_view: a section at least 50% visible (or filling the screen) for 3 s. */
export function watchSections(sections: HTMLElement[]) {
  const seconds = new Map<string, number>();
  const timers = new Map<string, number>();
  const reported = new Set<string>();
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const id = (e.target as HTMLElement).id;
        const visible = e.intersectionRatio >= 0.5 || e.intersectionRect.height >= innerHeight * 0.5;
        if (visible && !timers.has(id)) {
          timers.set(id, window.setInterval(() => {
            const s = (seconds.get(id) ?? 0) + 1;
            seconds.set(id, s);
            if (s >= 3 && !reported.has(id)) {
              reported.add(id);
              track('section_view', { section: id, seconds: s });
            }
          }, 1000));
        } else if (!visible && timers.has(id)) {
          window.clearInterval(timers.get(id));
          timers.delete(id);
        }
      }
    },
    { threshold: [0, 0.25, 0.5, 0.75, 1] },
  );
  for (const s of sections) io.observe(s);
}
