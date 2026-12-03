import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertTriangle, ShieldCheck, Tag, User, X } from 'lucide-react';
import { Button } from '@/components/ui/button.jsx';
import { Card, Alert, Badge } from '@/components/ui/surfaces.jsx';
import { Input } from '@/components/ui/form-controls.jsx';
import { EmptyState, FullPageSpinner } from '@/components/shared/index.jsx';
import { BookingProgress } from '@/features/booking/components/BookingProgress.jsx';
import { HoldCountdown } from '@/features/booking/components/HoldCountdown.jsx';
import { HoldExpiredPanel } from '@/features/booking/components/HoldExpiredPanel.jsx';
import { StaySummary } from '@/features/booking/components/StaySummary.jsx';
import { readSelection } from '@/features/booking/selection.js';
import { SimulatedCheckoutDialog } from '@/features/booking/components/SimulatedCheckoutDialog.jsx';
import { openRazorpayCheckout } from '@/features/booking/razorpayCheckout.js';
import { formatMoneyMinor, occupancyLabel, EXPIRED_MESSAGE } from '@/features/booking/bookingFormat.js';
import { useHold } from '@/features/booking/useHold.js';
import { useDocumentMeta } from '@/hooks/useDocumentMeta.js';
import { normalizeError } from '@/services/api.js';
import { bookingApi, paymentApi } from '@/services/endpoints.js';

/**
 * Step 4: check everything, then pay. The price is re-read from the server on arrival. Paying creates a server
 * order for the stored total; the booking becomes CONFIRMED only after the server verifies the payment.
 */
export function BookingReviewPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const holdId = params.get('holdId');
  const coupon = params.get('coupon');
  const isQuickReserve = params.get('quickReserve') === 'true' || Boolean(readSelection()?.quickReserve);
  const { hold, loading, error, reload, setHold } = useHold(holdId);
  const [phase, setPhase] = useState('idle'); // idle | creating | checkout | verifying
  const [priceChange, setPriceChange] = useState(null);
  const [failure, setFailure] = useState(null);
  const [expiredMessage, setExpiredMessage] = useState(null);
  const [simOrder, setSimOrder] = useState(null);
  const [gateway, setGateway] = useState(null);
  const [couponCode, setCouponCode] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState(null);
  const [availableOffers, setAvailableOffers] = useState(null);
  const repricedRef = useRef(false);
  const autoAppliedRef = useRef(false);

  useDocumentMeta({ title: 'Review your booking | Gokaasa', description: 'Review your stay and pay to confirm your booking.' });

  useEffect(() => {
    paymentApi.config().then(setGateway).catch(() => setGateway({ simulated: false, keyId: null }));
  }, []);

  useEffect(() => {
    if (!holdId) navigate('/', { replace: true });
  }, [holdId, navigate]);

  // Re-price once on arrival, so the total on screen is the server's current one before the guest pays.
  useEffect(() => {
    if (!hold || hold.status !== 'HELD' || repricedRef.current) return;
    repricedRef.current = true;
    bookingApi
      .requote(hold.id)
      .then((result) => {
        setHold(result.hold);
        if (result.changed) setPriceChange({ previousTotal: result.previousTotal, total: result.hold.quote.totals.total });
      })
      .catch((err) => {
        const normalized = normalizeError(err);
        if (normalized.details?.code === 'HOLD_EXPIRED') reload();
        else toast.error(normalized.message);
      });
  }, [hold, setHold, reload]);

  // A coupon code arriving via ?coupon= (from the Offers page's "Use Offer") is applied exactly once per
  // hold, through the same endpoint and the same inline error UI the manual Apply form uses -- never a
  // separate "guaranteed" path, and never a frontend-computed discount.
  useEffect(() => {
    if (!hold || hold.status !== 'HELD' || hold.quote.coupon || autoAppliedRef.current) return;
    const code = params.get('coupon');
    if (!code) return;
    autoAppliedRef.current = true;
    applyCoupon(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hold]);

  // Offers this specific booking actually qualifies for right now -- a courtesy preview; applying still
  // goes through the authoritative endpoint, which re-validates and reserves atomically.
  useEffect(() => {
    if (!hold || hold.quote.coupon) {
      setAvailableOffers(null);
      return;
    }
    let cancelled = false;
    bookingApi.holdCoupons(hold.id).then((items) => !cancelled && setAvailableOffers(items)).catch(() => !cancelled && setAvailableOffers([]));
    return () => { cancelled = true; };
  }, [hold?.id, hold?.quote.coupon]);

  useEffect(() => {
    if (!hold) return;
    if (hold.guestDetails == null && hold.status === 'HELD') {
      const next = new URLSearchParams({ holdId: String(hold.id) });
      if (coupon) next.set('coupon', coupon);
      if (isQuickReserve) next.set('quickReserve', 'true');
      navigate(`/booking/guest-details?${next}`, { replace: true });
    }
    if (hold.status === 'CONVERTED' && hold.bookingId) navigate(`/booking/confirmation/${hold.bookingId}`, { replace: true });
  }, [hold, navigate]);

  if (!holdId) return null;
  if (loading) return <FullPageSpinner label="Loading your booking" />;
  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState title="We couldn't load your booking" description={error.message} action={<Button onClick={reload}>Try again</Button>} />
      </div>
    );
  }
  if (!hold) return null;

  const ended = expiredMessage || hold.status === 'EXPIRED' || hold.status === 'RELEASED';
  const busy = phase !== 'idle';

  const handleCreateError = (err) => {
    const normalized = normalizeError(err);
    const code = normalized.details?.code;
    if (code === 'PRICE_CHANGED') {
      setPriceChange({ previousTotal: normalized.details.previousTotal, total: normalized.details.total });
      return;
    }
    if (code === 'HOLD_EXPIRED') {
      setExpiredMessage(EXPIRED_MESSAGE);
      return;
    }
    if (code === 'ALREADY_PAID') {
      navigate(`/booking/confirmation/${hold.bookingId}`, { replace: true });
      return;
    }
    toast.error(normalized.message);
  };

  const completePayment = async (payload) => {
    setPhase('verifying');
    try {
      const result = await paymentApi.verify(payload);
      navigate(`/booking/confirmation/${result.booking.id}`, { replace: true });
    } catch (err) {
      const normalized = normalizeError(err);
      if (normalized.details?.code === 'HOLD_EXPIRED_REFUNDED') {
        setExpiredMessage(normalized.message);
      } else {
        setFailure(normalized.message);
        toast.error(normalized.message);
      }
    } finally {
      setPhase('idle');
    }
  };

  const reportFailed = (orderId, reason) => {
    paymentApi.failed(orderId, reason).catch(() => { });
    setPhase('idle');
    setFailure('The payment was not completed. Your rooms are still held, so you can try again.');
  };

  const startPayment = async () => {
    setFailure(null);
    setPhase('creating');
    let order;
    try {
      order = await paymentApi.createOrder(hold.id);
    } catch (err) {
      setPhase('idle');
      handleCreateError(err);
      return;
    }
    if (order.simulated) {
      setPhase('checkout');
      setSimOrder(order);
      return;
    }
    setPhase('checkout');
    try {
      await openRazorpayCheckout({
        scriptUrl: gateway?.checkoutScriptUrl,
        keyId: order.keyId,
        orderId: order.orderId,
        amount: order.amount,
        currency: order.currency,
        description: order.description,
        prefill: order.prefill,
        onSuccess: completePayment,
        onFailure: (reason) => reportFailed(order.orderId, reason),
        onDismiss: () => reportFailed(order.orderId, 'CHECKOUT_DISMISSED'),
      });
    } catch (err) {
      setPhase('idle');
      toast.error(normalizeError(err).message);
    }
  };

  const acceptNewPrice = async () => {
    setPhase('creating');
    try {
      const result = await bookingApi.requote(hold.id);
      setHold(result.hold);
      setPriceChange(null);
      toast.success('Updated to the new total.');
    } catch (err) {
      handleRequoteError(err);
    } finally {
      setPhase('idle');
    }
  };

  const handleRequoteError = (err) => {
    const normalized = normalizeError(err);
    if (normalized.details?.code === 'HOLD_EXPIRED') setExpiredMessage(EXPIRED_MESSAGE);
    else toast.error(normalized.message);
  };

  const applyCoupon = async (eventOrCode) => {
    const code = typeof eventOrCode === 'string' ? eventOrCode : couponCode.trim();
    if (eventOrCode && typeof eventOrCode !== 'string') eventOrCode.preventDefault();
    if (!code) return;
    setCouponBusy(true);
    setCouponError(null);
    try {
      const updated = await bookingApi.applyCoupon(hold.id, code);
      setHold(updated);
      setCouponCode('');
      toast.success('Coupon applied');
    } catch (err) {
      setCouponError(normalizeError(err).message);
    } finally {
      setCouponBusy(false);
    }
  };

  const removeCoupon = async () => {
    setCouponBusy(true);
    try {
      const updated = await bookingApi.removeCoupon(hold.id);
      setHold(updated);
      toast.success('Coupon removed');
    } catch (err) {
      toast.error(normalizeError(err).message);
    } finally {
      setCouponBusy(false);
    }
  };

  const [releasing, setReleasing] = useState(false);
  const release = async () => {
    if (releasing) return;
    setReleasing(true);
    try {
      await bookingApi.release(hold.id);
    } finally {
      setReleasing(false);
      navigate('/', { replace: true });
    }
  };

  const primary = hold.guestDetails?.primaryContact;
  const cta = priceChange ? 'Accept the new total' : failure ? 'Retry payment' : `Pay ${formatMoneyMinor(hold.quote.totals.total, hold.quote.totals.currency)}`;
  const onCta = priceChange ? acceptNewPrice : startPayment;

  return (
    <div className="booking-review-page mx-auto w-full max-w-6xl px-4 py-4 pb-28 sm:px-6 lg:pb-8">
      <BookingProgress current={busy ? 4 : 3} />
      {ended ? (
        <HoldExpiredPanel message={expiredMessage ?? EXPIRED_MESSAGE} />
      ) : (
        <div className="booking-review-layout grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="booking-review-main min-w-0 space-y-3">
            <div className="review-hold-countdown">
              <HoldCountdown expiresAt={hold.expiresAt} onExpire={reload} />
            </div>

            {priceChange && (
              <Alert tone="warning" title="The price for your stay has changed">
                It was {formatMoneyMinor(priceChange.previousTotal, hold.quote.totals.currency)} and is now{' '}
                <strong>{formatMoneyMinor(priceChange.total, hold.quote.totals.currency)}</strong>. Accept the new total to continue to payment.
              </Alert>
            )}
            {failure && !priceChange && (
              <Alert tone="error" title="Payment not completed">
                {failure}
              </Alert>
            )}

            <Card className="review-card review-guests-card space-y-4 p-4">
              <h2 className="text-base font-semibold text-[var(--text-strong)]">Guests</h2>
              {primary && (
                <p className="flex items-start gap-2 text-sm text-[var(--text-body)]">
                  <User className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                  <span>
                    {primary.firstName} {primary.lastName} · {primary.email} · {primary.mobile}
                  </span>
                </p>
              )}
              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3 text-sm text-[var(--text-body)]">
                {(hold.guestDetails?.rooms ?? []).map((room) => (
                  <div key={room.roomIndex} className="flex flex-wrap items-baseline gap-2">
                    <span className="font-semibold text-[var(--text-strong)]">Room {room.roomIndex + 1}:</span>
                    <span>{room.guests.map((guest, idx) => `${idx + 1}) ${guest.firstName} ${guest.lastName}${guest.age != null && guest.age !== '' ? ` (${guest.age})` : ''}`).join(', ')}</span>
                  </div>
                ))}
                {((hold.guestDetails?.pets?.length > 0) || (hold.petsCount > 0) || (hold.quote?.stay?.petsCount > 0)) && (
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-semibold text-[var(--text-strong)]">🐾 Pets:</span>
                    <span>
                      {hold.guestDetails?.pets?.length > 0
                        ? hold.guestDetails.pets.map((p, idx) => `${idx + 1}) ${p.name ? (p.breed ? `${p.name} (${p.breed})` : p.name) : `Pet ${idx + 1}`}`).join(', ')
                        : `1) Pet 1`}
                    </span>
                  </div>
                )}
              </div>
              {hold.guestDetails?.companyName && <p className="text-sm text-[var(--text-body)]">Company: {hold.guestDetails.companyName}</p>}
              {hold.guestDetails?.gstNumber && <p className="text-sm text-[var(--text-body)]">GST: {hold.guestDetails.gstNumber}</p>}
              {hold.guestDetails?.specialRequest && <p className="text-sm text-[var(--text-body)]">Requests: {hold.guestDetails.specialRequest}</p>}
              <Button
                variant="link"
                size="sm"
                onClick={() => {
                  const next = new URLSearchParams({ holdId: String(hold.id) });
                  if (coupon) next.set('coupon', coupon);
                  navigate(`/booking/guest-details?${next}`);
                }}
              >
                Edit guest details
              </Button>
            </Card>

            <Card className="review-card review-coupon-card space-y-3 p-4">
              <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--text-strong)]">
                <Tag className="h-4 w-4 text-brand-600" aria-hidden="true" /> Coupon
              </h2>
              {hold.quote.coupon ? (
                <div className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-success-200 bg-success-50 px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <Badge tone="success">{hold.quote.coupon.code}</Badge>
                    <span className="text-sm text-success-700">applied</span>
                  </div>
                  <Button type="button" variant="ghost" size="sm" onClick={removeCoupon} disabled={couponBusy}>
                    <X className="h-3.5 w-3.5" aria-hidden="true" /> Remove
                  </Button>
                </div>
              ) : (
                <form onSubmit={applyCoupon} className="flex items-start gap-2">
                  <Input
                    aria-label="Coupon code"
                    placeholder="Enter coupon code"
                    value={couponCode}
                    onChange={(e) => { setCouponCode(e.target.value); setCouponError(null); }}
                    className="flex-1 uppercase"
                    disabled={couponBusy}
                  />
                  <Button type="submit" variant="secondary" loading={couponBusy} disabled={!couponCode.trim()}>
                    Apply
                  </Button>
                </form>
              )}
              {couponError && <p className="text-sm text-danger-600">{couponError}</p>}

              {!hold.quote.coupon && availableOffers && availableOffers.length > 0 && (
                <div className="review-offers space-y-2 border-t border-[var(--border-subtle)] pt-3">
                  <p className="text-sm font-medium text-[var(--text-strong)]">Available offers for this booking</p>
                  <ul className="review-offer-grid">
                    {availableOffers.map((offer) => (
                      <li key={offer.code} className="review-offer-tile flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] px-3 py-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--text-strong)]">{offer.title}</p>
                          <p className="truncate text-xs text-[var(--text-muted)]">Eligible for this booking</p>
                        </div>
                        <Button type="button" variant="secondary" size="sm" loading={couponBusy} onClick={() => applyCoupon(offer.code)}>
                          Apply
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {!hold.quote.coupon && availableOffers && availableOffers.length === 0 && (
                <p className="text-sm text-[var(--text-muted)]">You're already getting our best available price.</p>
              )}
            </Card>

            <Card className="review-card review-policy-card space-y-3 p-4">
              <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--text-strong)]">
                <ShieldCheck className="h-4 w-4 text-brand-600" aria-hidden="true" /> Cancellation policy
              </h2>
              <p className="text-sm text-[var(--text-body)]">{hold.quote.cancellationPolicy.description}</p>
              <p className="flex items-start gap-2 text-xs text-[var(--text-muted)]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Cancellation refunds follow the policy shown here, as it was when you booked. {occupancyLabel(hold.quote.stay.occupancy, hold.petsCount || hold.guestDetails?.pets?.length || hold.quote.stay.petsCount)}.
              </p>
            </Card>

            <div className="review-payment-actions hidden flex-wrap items-center gap-3 lg:flex">
              <Button size="lg" className="flex-1" onClick={onCta} loading={busy} disabled={busy}>
                {busy ? (phase === 'verifying' ? 'Confirming your payment…' : 'Opening secure checkout…') : cta}
              </Button>
              <Button variant="ghost" onClick={release} loading={releasing} disabled={busy || releasing}>
                Cancel and release rooms
              </Button>
            </div>
          </div>

          <aside className="booking-review-summary lg:sticky lg:top-20 lg:self-start">
            <StaySummary quote={hold.quote} petsCount={hold.petsCount || hold.guestDetails?.pets?.length} pets={hold.guestDetails?.pets} className="guest-stay-summary review-stay-summary" />
          </aside>
        </div>
      )}

      {!ended && (
        <div className="mobile-booking-action-bar fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 shadow-lg lg:hidden">
          <Button size="lg" className="w-full" onClick={onCta} loading={busy} disabled={busy}>
            {busy ? (phase === 'verifying' ? 'Confirming…' : 'Opening checkout…') : cta}
          </Button>
        </div>
      )}

      {simOrder && (
        <SimulatedCheckoutDialog
          order={simOrder}
          onClose={() => {
            setSimOrder(null);
            setPhase('idle');
          }}
          onPaid={async (payload) => {
            setSimOrder(null);
            await completePayment(payload);
          }}
          onFailed={() => {
            setSimOrder(null);
            reportFailed(simOrder.orderId, 'SIMULATED_DECLINE');
          }}
        />
      )}
    </div>
  );
}
