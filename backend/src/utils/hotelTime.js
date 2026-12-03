export function formatTime12Hour(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return '';
  const [hStr, mStr = '00'] = hhmm.slice(0, 5).split(':');
  const h = Number(hStr);
  if (Number.isNaN(h)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${mStr.padStart(2, '0')} ${period}`;
}
