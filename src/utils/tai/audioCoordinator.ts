/**
 * v6.8.3 P0 — AUDIO OWNERSHIP.
 *
 * Invariant 1 of the session contract: at most ONE microphone owner and ONE audible playback owner.
 * Ownership is a token bound to an adapter and an epoch. Acquiring while another owner holds the
 * device fails loudly instead of silently producing two captures (and, for Grok, two bills).
 */
export type AudioDevice = 'microphone' | 'playback';
export interface AudioOwnership { device: AudioDevice; owner: string; epoch: number; token: number }

export class AudioCoordinator {
  private held: Partial<Record<AudioDevice, AudioOwnership>> = {};
  private seq = 0;

  holder(device: AudioDevice): AudioOwnership | undefined { return this.held[device]; }

  acquire(device: AudioDevice, owner: string, epoch: number): AudioOwnership {
    const current = this.held[device];
    if (current && !(current.owner === owner && current.epoch === epoch))
      throw new Error(`${device === 'microphone' ? 'Microphone' : 'Speaker'} already owned by ${current.owner} (epoch ${current.epoch}); stop it first`);
    if (current) return current;
    const next = { device, owner, epoch, token: ++this.seq };
    this.held[device] = next;
    return next;
  }

  /** Releases only the exact token; a stale owner can never release a newer owner's device. */
  release(o: AudioOwnership | undefined | null): boolean {
    if (!o) return false;
    const current = this.held[o.device];
    if (!current || current.token !== o.token) return false;
    delete this.held[o.device];
    return true;
  }

  /** Releases everything held by an owner/epoch (adapter switch, stop, crash). */
  releaseOwner(owner: string, epoch: number): AudioDevice[] {
    const released: AudioDevice[] = [];
    for (const d of ['microphone', 'playback'] as const) {
      const h = this.held[d];
      if (h && h.owner === owner && h.epoch === epoch) { delete this.held[d]; released.push(d); }
    }
    return released;
  }
}
