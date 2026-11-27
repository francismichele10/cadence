import { DayStripItem } from '@/types/michele';

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isSameLocalDay(isoString: string, targetDateKey: string): boolean {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return false;
  return toLocalDateKey(parsed) === targetDateKey;
}

export function formatHeaderDate(date: Date = new Date()): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = SHORT_MONTHS[date.getMonth()];
  return `Today ${day} ${month}`;
}

export function formatShortDate(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}`;
}

export function formatTime12Compact(date: Date): string {
  const hours24 = date.getHours();
  const minutes = date.getMinutes();
  const hours12 = hours24 % 12 || 12;
  const minsStr = String(minutes).padStart(2, '0');
  return `${hours12}:${minsStr}`;
}

export function formatTimeWithMeridiem(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const hours24 = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const meridiem = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${minutes} ${meridiem}`;
}

export function formatTimeRange(startIso: string, endIso: string | null): string {
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return '';
  const startText = formatTime12Compact(start);
  if (!endIso) {
    return formatTimeWithMeridiem(startIso);
  }
  const end = new Date(endIso);
  if (Number.isNaN(end.getTime())) return formatTimeWithMeridiem(startIso);
  return `${startText}–${formatTime12Compact(end)}`;
}

export function getWeekStripDates(anchorDate: Date = new Date()): DayStripItem[] {
  const todayKey = toLocalDateKey(new Date());
  const start = new Date(anchorDate);
  start.setHours(0, 0, 0, 0);
  // Center the 7-day strip on anchorDate (3 days before, anchorDate, 3 days after)
  // or Sunday-Saturday week containing anchorDate. Let's use Sunday-Saturday of current week
  // so Sun..Sat matches the screenshot strip cleanly while always including today.
  const dayOfWeek = start.getDay();
  start.setDate(start.getDate() - dayOfWeek);

  const items: DayStripItem[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const isoDate = toLocalDateKey(d);
    items.push({
      date: d,
      isoDate,
      dayLabel: SHORT_DAYS[d.getDay()],
      dayNumber: String(d.getDate()),
      isToday: isoDate === todayKey,
    });
  }
  return items;
}

export function formatRelativeCountdown(startIso: string): string {
  const target = new Date(startIso).getTime();
  const now = Date.now();
  const diffMin = Math.round((target - now) / 60000);
  if (diffMin <= 0 && diffMin > -60) return 'Happening now';
  if (diffMin <= -60) return 'Earlier today';
  if (diffMin < 60) return `Starts in ${diffMin} min`;
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hours < 24) {
    return mins > 0 ? `In ${hours}h ${mins}m` : `In ${hours}h`;
  }
  const days = Math.floor(hours / 24);
  return days === 1 ? 'Tomorrow' : `In ${days} days`;
}

export function buildLocalIso(
  dayOffset: number,
  hour24: number,
  minute: number = 0
): string {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour24, minute, 0, 0);
  return d.toISOString();
}
