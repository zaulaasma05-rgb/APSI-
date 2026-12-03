export function formatRupiah(amount: number): string {
  return 'Rp ' + Math.round(amount).toLocaleString('id-ID');
}

export function formatTimeWIB(timestamp: number): string {
  const date = new Date(timestamp);
  return (
    date.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }) + ' WIB'
  );
}

export function formatDurationParts(createdAt: number, now: number): {
  totalMinutes: number;
  minutes: number;
  seconds: number;
  formatted: string;
} {
  const diffSec = Math.max(0, Math.floor((now - createdAt) / 1000));
  const totalMinutes = Math.floor(diffSec / 60);
  const seconds = diffSec % 60;
  const formatted = `${String(totalMinutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  return {
    totalMinutes,
    minutes: totalMinutes,
    seconds,
    formatted,
  };
}
