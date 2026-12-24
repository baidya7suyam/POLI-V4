import { api, type PosDisplaySnapshot } from './api.ts';

function channelNameForBranch(branchId: number): string {
  return `poli-pos-display-${branchId}`;
}

/**
 * Broadcasts a POS display snapshot across both:
 * 1) Same-browser dual-monitor tabs/windows via BroadcastChannel (instant)
 * 2) Cross-device tablets/monitors on Wi-Fi via PUT /api/pos-display/:branchId
 */
export async function publishPosDisplay(
  branchId: number,
  patch: Partial<PosDisplaySnapshot>,
): Promise<PosDisplaySnapshot> {
  const { snapshot } = await api.updatePosDisplay(branchId, patch);
  if (typeof BroadcastChannel !== 'undefined') {
    const ch = new BroadcastChannel(channelNameForBranch(branchId));
    ch.postMessage(snapshot);
    ch.close();
  }
  return snapshot;
}

export function broadcastLocalPosDisplay(snapshot: PosDisplaySnapshot): void {
  if (typeof BroadcastChannel !== 'undefined') {
    const ch = new BroadcastChannel(channelNameForBranch(snapshot.branchId));
    ch.postMessage(snapshot);
    ch.close();
  }
}

/**
 * Subscribes to live display updates for a branch using BroadcastChannel + HTTP polling fallback.
 * Returns an unsubscribe cleanup function.
 */
export function subscribePosDisplay(
  branchId: number,
  onUpdate: (snapshot: PosDisplaySnapshot) => void,
  pollIntervalMs = 1200,
): () => void {
  let cancelled = false;
  let lastVersion = -1;

  const deliver = (snap: PosDisplaySnapshot) => {
    if (cancelled) return;
    if (snap.version >= lastVersion) {
      lastVersion = snap.version;
      onUpdate(snap);
    }
  };

  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    bc = new BroadcastChannel(channelNameForBranch(branchId));
    bc.onmessage = (event: MessageEvent<PosDisplaySnapshot>) => {
      if (event.data && event.data.branchId === branchId) {
        deliver(event.data);
      }
    };
  }

  const poll = async () => {
    try {
      const { snapshot } = await api.getPosDisplay(branchId);
      deliver(snapshot);
    } catch {
      // Keep last known frame visible during transient network hiccups
    }
  };

  void poll();
  const timer = window.setInterval(() => {
    void poll();
  }, pollIntervalMs);

  return () => {
    cancelled = true;
    window.clearInterval(timer);
    if (bc) bc.close();
  };
}
