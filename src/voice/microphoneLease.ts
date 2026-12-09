import { desktop } from "../desktop";

const leases = new WeakMap<MediaStream, number>();

export async function acquireMicrophone(constraints: MediaStreamConstraints, liveId?: number): Promise<MediaStream> {
  const lease = desktop ? await desktop.micAcquire(liveId) : undefined;
  if (lease === null) {
    const error = new Error("The microphone is in use by another Momo session.");
    error.name = "MicrophoneBusyError";
    throw error;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    if (lease !== undefined) leases.set(stream, lease);
    return stream;
  } catch (error) {
    if (lease !== undefined) desktop?.micRelease(lease);
    throw error;
  }
}

export function releaseMicrophone(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop();
  const lease = leases.get(stream);
  if (lease !== undefined) {
    leases.delete(stream);
    desktop?.micRelease(lease);
  }
}
