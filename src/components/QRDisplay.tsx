import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

type Props = {
  value: string;
  label: string;
};

export function QRDisplay({ value, label }: Props) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setDataUrl(null);
    setError(null);
    QRCode.toDataURL(value, { errorCorrectionLevel: 'L', margin: 4, width: 360 })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setError('Не вдалося згенерувати QR-код (код завеликий). Скористайтесь текстовим варіантом нижче.');
      });
    return () => {
      cancelled = true;
    };
  }, [value]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Не вдалося скопіювати автоматично — виділіть текст вручну.');
    }
  };

  return (
    <div className="qr-display">
      <p className="qr-display__label">{label}</p>
      {dataUrl && <img src={dataUrl} alt={label} width={360} height={360} />}
      {error && <p className="error-text">{error}</p>}
      <details className="qr-display__fallback">
        <summary>Камера не сканує? Скопіюйте код текстом</summary>
        <textarea readOnly value={value} rows={4} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" onClick={handleCopy}>
          {copied ? 'Скопійовано!' : 'Копіювати'}
        </button>
      </details>
    </div>
  );
}
