export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? '-' : '';
  const digits = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}Rp ${digits}`;
}

export function formatDateWIB(timestamp: number): string {
  const wibDate = new Date(timestamp + 7 * 60 * 60 * 1000);
  const yyyy = wibDate.getUTCFullYear();
  const mm = String(wibDate.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(wibDate.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatTimeWIB(timestamp: number): string {
  const wibDate = new Date(timestamp + 7 * 60 * 60 * 1000);
  const hh = String(wibDate.getUTCHours()).padStart(2, '0');
  const mm = String(wibDate.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm} WIB`;
}

export function formatClockWIB(timestamp: number): string {
  const wibDate = new Date(timestamp + 7 * 60 * 60 * 1000);
  const hh = String(wibDate.getUTCHours()).padStart(2, '0');
  const mm = String(wibDate.getUTCMinutes()).padStart(2, '0');
  const ss = String(wibDate.getUTCSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss} WIB`;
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
