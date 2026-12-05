export const halfHourSlots = Array.from({ length: 48 }, (_, index) =>
  String(Math.floor(index / 2)).padStart(2, '0') + (index % 2 ? ':30' : ':00'));

export function scheduleTimes(day, today, now) {
  return day === today ? halfHourSlots.filter(time => time > now) : halfHourSlots;
}

export function defaultScheduleTime(requested, options) {
  return options.find(time => time >= requested) ?? options.at(-1) ?? '';
}

export function durationLabel(value) {
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return [hours && hours + '시간', minutes && minutes + '분'].filter(Boolean).join(' ');
}
