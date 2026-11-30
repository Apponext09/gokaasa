import { Bed, CalendarDays, Clock, MapPin, ShieldCheck, Users } from 'lucide-react';
import { SafeImage } from '@/components/shared/SafeImage.jsx';
import { formatMoneyMinor, formatStayDate, occupancyLabel } from '../bookingFormat.js';
import { formatTime12Hour } from '@/features/hotels/hotelTime.js';

/** The booking's facts and price breakdown. Shown from the server's quote, never from the browser's own numbers. */
export function StaySummary({ quote, petsCount, pets = [], className = '' }) {
  const { hotel, room, ratePlan, cancellationPolicy, stay, totals, coupon } = quote;
  const effectivePets = Number(petsCount ?? stay.petsCount ?? quote.petsCount ?? 0);
  const money = (minor) => formatMoneyMinor(minor, totals.currency);
  return (
    <article className={`stay-summary overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-sm ${className}`} aria-label="Booking summary">
      <div className="stay-summary-media aspect-[16/9] bg-[var(--surface-muted)]">
        <SafeImage src={hotel.imageUrl} alt={hotel.name} className="h-full w-full object-cover" sizes="(min-width: 1024px) 22rem, 100vw" />
      </div>
      <div className="stay-summary-body space-y-4 p-5">
        <div className="stay-summary-identity">
          <h2 className="text-lg font-semibold text-[var(--text-strong)]">{hotel.name}</h2>
          <p className="flex items-start gap-1.5 text-sm text-[var(--text-muted)]">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {hotel.address}
          </p>
        </div>

        <dl className="stay-summary-facts grid gap-3 text-sm">
          <div className="flex gap-2">
            <Bed className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            <div>
              <dt className="sr-only">Room</dt>
              <dd className="font-medium text-[var(--text-strong)]">{room.name}</dd>
              <dd className="text-[var(--text-muted)]">
                {ratePlan.name} · {ratePlan.mealPlanName ?? ratePlan.mealPlan.replace(/_/g, ' ').toLowerCase()}
              </dd>
            </div>
          </div>
          <div className="flex gap-2">
            <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            <div>
              <dt className="sr-only">Dates</dt>
              <dd className="font-medium text-[var(--text-strong)]">
                {formatStayDate(stay.checkIn)} → {formatStayDate(stay.checkOut)} · {stay.nights} night{stay.nights === 1 ? '' : 's'}
              </dd>
            </div>
          </div>
          <div className="flex gap-2">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            <div>
              <dt className="sr-only">Check-in and Check-out</dt>
              <dd className="text-xs text-[var(--text-body)] whitespace-nowrap">
                Check-in from {formatTime12Hour(hotel.checkInTime || (hotel.checkInAt ? new Date(hotel.checkInAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: hotel.timeZone }) : '14:00'))} · Check-out before {formatTime12Hour(hotel.checkOutTime || '11:00')}
              </dd>
            </div>
          </div>
          <div className="flex gap-2">
            <Users className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            <div className="space-y-1 text-sm text-[var(--text-body)]">
              <div>{occupancyLabel(stay.occupancy, effectivePets)}</div>
              {pets && pets.length > 0 && (
                <div className="flex flex-wrap items-baseline gap-1.5">
                  <span className="font-semibold text-[var(--text-strong)]">🐾 Pets:</span>
                  <span>{pets.map((p, idx) => `${idx + 1}) ${p.name ? (p.breed ? `${p.name} (${p.breed})` : p.name) : `Pet ${idx + 1}`}`).join(', ')}</span>
                </div>
              )}
            </div>
          </div>
          <div className="flex gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            <div>
              <dt className="font-medium text-[var(--text-strong)]">Cancellation</dt>
              <dd className="text-[var(--text-muted)]">{cancellationPolicy.description}</dd>
            </div>
          </div>
        </dl>

        <div className="stay-summary-price space-y-1.5 border-t border-[var(--border-subtle)] pt-4 text-sm" aria-label="Price breakdown">
          <Row label={`${stay.rooms} room${stay.rooms === 1 ? '' : 's'} × ${stay.nights} night${stay.nights === 1 ? '' : 's'}`} value={money(totals.subtotal)} />
          {totals.discount > 0 && <Row label="Discount" value={`−${money(totals.discount)}`} tone="success" />}
          <Row label="Taxes" value={money(totals.taxes)} />
          {coupon && <Row label={`Coupon (${coupon.code})`} value={`−${money(totals.couponDiscount)}`} tone="success" />}
          <div className="flex items-baseline justify-between border-t border-[var(--border-subtle)] pt-3 text-base">
            <span className="font-semibold text-[var(--text-strong)]">Total</span>
            <span className="text-lg font-semibold text-[var(--text-strong)]" data-testid="total-amount">{money(totals.total)}</span>
          </div>
        </div>
      </div>
    </article>
  );
}

function Row({ label, value, tone }) {
  return (
    <div className="flex items-center justify-between text-[var(--text-body)]">
      <span>{label}</span>
      <span className={tone === 'success' ? 'text-success-600' : undefined}>{value}</span>
    </div>
  );
}
