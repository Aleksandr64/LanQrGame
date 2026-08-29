import { useEffect, useId, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

type Props = {
  active: boolean;
  onResult: (value: string) => void;
};

export function QRScanner({ active, onResult }: Props) {
  const reactId = useId();
  const containerId = `qr-scanner-${reactId.replace(/[^a-zA-Z0-9-]/g, '')}`;
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualValue, setManualValue] = useState('');

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let matched = false;
    let started = false;
    const scanner = new Html5Qrcode(containerId, { verbose: false });

    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decodedText) => {
          if (cancelled || matched) return;
          matched = true;
          onResult(decodedText);
        },
        () => {
          // decode attempt failed for this frame — normal while camera searches for a code
        },
      )
      .then(() => {
        started = true;
      })
      .catch(() => {
        if (!cancelled) setCameraError('Немає доступу до камери. Скористайтесь полем нижче, щоб вставити код вручну.');
      });

    return () => {
      cancelled = true;
      if (started) {
        scanner
          .stop()
          .then(() => scanner.clear())
          .catch(() => {});
      }
    };
  }, [active, containerId, onResult]);

  return (
    <div className="qr-scanner">
      <div id={containerId} className="qr-scanner__viewport" />
      {cameraError && <p className="error-text">{cameraError}</p>}
      <details className="qr-scanner__fallback" open={!!cameraError}>
        <summary>Або вставте код текстом вручну</summary>
        <textarea
          value={manualValue}
          onChange={(e) => setManualValue(e.target.value)}
          rows={4}
          placeholder="Вставте скопійований код тут"
        />
        <button
          type="button"
          onClick={() => {
            const trimmed = manualValue.trim();
            if (trimmed) onResult(trimmed);
          }}
        >
          Застосувати
        </button>
      </details>
    </div>
  );
}
