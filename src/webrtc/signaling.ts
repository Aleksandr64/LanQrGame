import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';

const ICE_GATHERING_TIMEOUT_MS = 8000;

export function waitForIceGatheringComplete(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      pc.removeEventListener('icegatheringstatechange', onChange);
      resolve();
    };
    const onChange = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    pc.addEventListener('icegatheringstatechange', onChange);
    setTimeout(finish, ICE_GATHERING_TIMEOUT_MS);
  });
}

const MAX_HOST_CANDIDATES = 2;
const MAX_SRFLX_CANDIDATES = 1;

/**
 * Non-trickle QR signaling has to fit every ICE candidate into one code. Phones with
 * several active interfaces (wifi + cellular + IPv6) can gather 6-10+ candidate lines,
 * which pushes the QR to a version too dense for a phone camera to lock onto reliably.
 * We only need one working path, so keep a couple of UDP/IPv4 host candidates (LAN)
 * plus one srflx (cross-network fallback) and drop the rest.
 */
function pruneCandidates(sdp: string): string {
  const lines = sdp.split('\r\n');
  const isNotIPv6 = (address: string) => !address.includes(':');

  const candidates: Array<{ index: number; transport: string; type: string; address: string }> = [];
  lines.forEach((line, index) => {
    const match = /^a=candidate:\S+ \d+ (udp|tcp) \d+ (\S+) \d+ typ (\S+)/i.exec(line);
    if (match) candidates.push({ index, transport: match[1].toLowerCase(), address: match[2], type: match[3] });
  });

  const udp = candidates.filter((c) => c.transport === 'udp');
  const host = udp.filter((c) => c.type === 'host' && isNotIPv6(c.address));
  const srflx = udp.filter((c) => c.type === 'srflx' && isNotIPv6(c.address));

  const keepIndexes = new Set<number>();
  for (const c of host.slice(0, MAX_HOST_CANDIDATES)) keepIndexes.add(c.index);
  for (const c of srflx.slice(0, MAX_SRFLX_CANDIDATES)) keepIndexes.add(c.index);
  // Unusual network setup (e.g. IPv6-only) — fall back to keeping the first couple of UDP candidates as-is.
  if (keepIndexes.size === 0) {
    for (const c of udp.slice(0, MAX_HOST_CANDIDATES)) keepIndexes.add(c.index);
  }

  const candidateLineIndexes = new Set(candidates.map((c) => c.index));
  return lines.filter((_line, index) => !candidateLineIndexes.has(index) || keepIndexes.has(index)).join('\r\n');
}

export function encodeDescription(desc: RTCSessionDescriptionInit): string {
  const pruned: RTCSessionDescriptionInit = {
    type: desc.type,
    sdp: desc.sdp ? pruneCandidates(desc.sdp) : desc.sdp,
  };
  const json = JSON.stringify(pruned);
  return compressToEncodedURIComponent(json);
}

export function decodeDescription(payload: string): RTCSessionDescriptionInit {
  const json = decompressFromEncodedURIComponent(payload.trim());
  if (!json) throw new Error('Не вдалося розпакувати дані — код пошкоджений або не той.');
  const parsed = JSON.parse(json);
  if (parsed?.type !== 'offer' && parsed?.type !== 'answer') {
    throw new Error('Розпізнаний код не є коректним WebRTC-описом.');
  }
  return parsed as RTCSessionDescriptionInit;
}
