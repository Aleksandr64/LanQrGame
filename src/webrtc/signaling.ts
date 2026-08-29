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

export function encodeDescription(desc: RTCSessionDescriptionInit): string {
  const json = JSON.stringify(desc);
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
