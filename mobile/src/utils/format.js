/** Display helpers. Dates are calendar days, formatted in UTC to avoid a day shift -- mirrors the
 * website's bookingFormat.js exactly, since the backend hands both clients the same ISO date strings. */

export function formatStayDate(iso, options = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!iso) return '';
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { ...options, timeZone: 'UTC' });
}

/** Every price in the backend is an integer in minor units (paise) -- never a float, never recomputed here. */
export function formatMoneyMinor(minor, currency = 'INR') {
  if (minor == null) return '';
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(minor) / 100);
}

export function formatCountdown(seconds) {
  const safe = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safe / 60);
  return `${String(minutes).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

export function occupancyLabel(occupancy = [], petsCount = 0) {
  const adults = occupancy.reduce((sum, room) => sum + (room.adults || 0), 0);
  const children = occupancy.reduce((sum, room) => sum + ((room.childAges && room.childAges.length) || 0), 0);
  const pets = petsCount || occupancy.reduce((sum, room) => sum + (room.pets || 0), 0);
  const rooms = occupancy.length;
  return `${rooms} room${rooms === 1 ? '' : 's'} · ${adults} adult${adults === 1 ? '' : 's'}${children ? ` · ${children} child${children === 1 ? '' : 'ren'}` : ''}${pets ? ` · ${pets} pet${pets === 1 ? '' : 's'}` : ''}`;
}

export function summarizeOccupancy(rooms = [], petsCount = 0) {
  const roomCount = rooms.length || 1;
  const adults = rooms.reduce((sum, r) => sum + (r.adults || 0), 0);
  const children = rooms.reduce((sum, r) => sum + ((r.childAges && r.childAges.length) || 0), 0);
  const pets = petsCount || rooms.reduce((sum, r) => sum + (r.pets || 0), 0);
  const totalGuests = adults + children;
  const plural = (n, word, suffix = 's') => `${n} ${word}${n === 1 ? '' : suffix}`;
  const petPart = pets ? ` · ${plural(pets, 'Pet')}` : '';
  if (roomCount === 1) {
    return `${plural(roomCount, 'Room')} · ${plural(adults, 'Adult')}${children ? ` · ${plural(children, 'Child', 'ren')}` : ''}${petPart}`;
  }
  return `${plural(roomCount, 'Room')} · ${plural(totalGuests, 'Guest')}${petPart}`;
}

/** Rooms separated by "|"; each room is "<adults>" optionally followed by "-<age>.<age>..." -- the exact
 * shareable URL form backend/src/domain/occupancy.js parses on the server. */
export function formatOccupancy(rooms) {
  return rooms.map((room) => `${room.adults}${room.childAges.length ? `-${room.childAges.join('.')}` : ''}`).join('|');
}

/** Reconstructs each room's occupancy from a booking's own guest list (age < 18 counts as a child). */
export function occupancyFromGuests(guests = []) {
  const rooms = new Map();
  for (const guest of guests) {
    const room = rooms.get(guest.roomIndex) ?? { adults: 0, childAges: [] };
    if (guest.age < 18) room.childAges.push(guest.age);
    else room.adults += 1;
    rooms.set(guest.roomIndex, room);
  }
  return [...rooms.entries()].sort(([a], [b]) => a - b).map(([, room]) => room);
}

export function todayIso() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysIso(iso, days) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function nightsBetween(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;
  return Math.round((new Date(`${checkOut}T00:00:00Z`) - new Date(`${checkIn}T00:00:00Z`)) / 86_400_000);
}

export function formatTime12Hour(value) {
  if (!value) return '';
  const match = String(value).match(/^(\d{1,2}):(\d{2})/);
  if (!match) return String(value);
  const hour = Number(match[1]);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return String(value);
  return `${hour % 12 || 12}:${match[2]} ${hour >= 12 ? 'PM' : 'AM'}`;
}

/** Matches backend/frontend slugifyPlace rule for shareable hotel URLs. */
export function slugifyPlace(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
