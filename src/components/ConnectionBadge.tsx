type Props = {
  label: string;
  status: string;
  rttMs: number | null;
};

const STATUS_LABELS: Record<string, string> = {
  idle: 'Очікування',
  gathering: 'Підготовка коду…',
  'awaiting-answer': 'Очікує сканування гостем',
  'awaiting-host': 'Очікує сканування хостом',
  connecting: "З'єднання…",
  connected: 'Підключено',
  failed: "Помилка з'єднання",
  closed: 'Закрито',
};

export function ConnectionBadge({ label, status, rttMs }: Props) {
  return (
    <span className={`badge badge--${status}`}>
      {label}: {STATUS_LABELS[status] ?? status}
      {rttMs !== null && status === 'connected' && ` (${rttMs} мс)`}
    </span>
  );
}
