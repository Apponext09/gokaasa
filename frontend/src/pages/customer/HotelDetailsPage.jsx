import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Building2,
  Calendar,
  ExternalLink,
  Info,
  MapPin,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Star,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';

import { Alert, Badge, Skeleton } from '@/components/ui/surfaces.jsx';
import { Button } from '@/components/ui/button.jsx';
import {
  EmptyState,
  formatDateTime,
  formatMoney,
} from '@/components/shared/index.jsx';

import { DateRangePicker } from '@/features/search/components/DateRangePicker.jsx';
import { DestinationField } from '@/features/search/components/DestinationField.jsx';
import { GuestsPopover } from '@/features/search/components/GuestsPopover.jsx';
import { HotelCard } from '@/features/search/components/HotelCard.jsx';

import { PublicGallery } from '@/features/hotels/components/PublicGallery.jsx';
import { AmenityGroups } from '@/features/hotels/components/AmenityGroups.jsx';
import { formatHotelLocation } from '@/features/hotels/hotelLocation.js';
import { formatTime12Hour } from '@/features/hotels/hotelTime.js';

import {
  RoomCard,
  UnavailableRooms,
} from '@/features/rooms/components/RoomOffers.jsx';

import { SelectionBar } from '@/features/booking/SelectionBar.jsx';
import {
  clearSelection,
  readSelection,
  saveSelection,
} from '@/features/booking/selection.js';

import { WishlistButton } from '@/components/shared/WishlistButton.jsx';
import { HotelReviewsSection } from '@/features/reviews/HotelReviewsSection.jsx';

import {
  formatOccupancy,
  nightsBetween,
  parseSearchParams,
  slugifyPlace,
  stayParams,
  summarizeOccupancy,
  todayIso,
  validateStay,
} from '@/features/search/searchParams.js';

import { OfferCard } from '@/features/offers/OfferCard.jsx';
import { useDocumentMeta } from '@/hooks/useDocumentMeta.js';
import { useAuth } from '@/features/auth/AuthContext.jsx';

import { discoveryApi, offerApi } from '@/services/endpoints.js';
import { offersForHotel } from '@/features/offers/offerHelpers.js';
import { normalizeError } from '@/services/api.js';


// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const titleCase = (slug = '') =>
  slug
    .split('-')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');

const shortDate = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

/**
 * Safely converts a value to a finite number.
 *
 * Important:
 * - null / undefined / empty string => null
 * - invalid number => null
 * - valid numeric string => number
 *
 * We intentionally DO NOT convert null to 0 because null usually means
 * "value not available", not "value is zero".
 */
const toNumberOrNull = (value) => {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
};

const formatRating = (value) => {
  const number = toNumberOrNull(value);

  return number !== null ? number.toFixed(1) : null;
};

const formatReviewCount = (value) => {
  const number = toNumberOrNull(value);

  return number !== null && number >= 0
    ? number.toLocaleString('en-IN')
    : null;
};


// -----------------------------------------------------------------------------
// Hotel JSON-LD
// -----------------------------------------------------------------------------

/** Adds Hotel structured data for search engines. Only fields that exist are included. */
function useHotelJsonLd(hotel) {
  useEffect(() => {
    if (!hotel) return undefined;

    const starRating = toNumberOrNull(hotel.starRating);
    const guestRating = toNumberOrNull(hotel.guestRating);
    const reviewCount = toNumberOrNull(hotel.reviewCount);
    const latitude = toNumberOrNull(hotel.latitude);
    const longitude = toNumberOrNull(hotel.longitude);

    const toAbsoluteUrl = (url) => {
      if (!url) return null;
      return /^https?:\/\//i.test(url) ? url : `${window.location.origin}${url.startsWith('/') ? '' : '/'}${url}`;
    };

    const hotelUrl = hotel.city && hotel.slug
      ? `${window.location.origin}/hotels/${slugifyPlace(hotel.city)}/${hotel.slug}`
      : window.location.href;

    const data = {
      '@context': 'https://schema.org',
      '@type': 'Hotel',
      url: hotelUrl,
      name: hotel.name,
      description: hotel.description ?? undefined,
      checkinTime: hotel.checkInTime ?? undefined,
      checkoutTime: hotel.checkOutTime ?? undefined,
      image: hotel.images
        ?.map((i) => toAbsoluteUrl(i.url))
        .filter(Boolean)
        .slice(0, 5),

      address: {
        '@type': 'PostalAddress',
        streetAddress: hotel.addressLine ?? undefined,
        addressLocality: hotel.city,
        addressRegion: hotel.state ?? undefined,
        postalCode: hotel.postalCode ?? undefined,
        addressCountry: hotel.countryCode,
      },

      ...(latitude !== null && longitude !== null
        ? {
            geo: {
              '@type': 'GeoCoordinates',
              latitude,
              longitude,
            },
          }
        : {}),

      ...(starRating !== null
        ? {
            starRating: {
              '@type': 'Rating',
              ratingValue: starRating,
            },
          }
        : {}),

      ...(guestRating !== null && reviewCount !== null && reviewCount > 0
        ? {
            aggregateRating: {
              '@type': 'AggregateRating',
              ratingValue: guestRating,
              reviewCount,
            },
          }
        : {}),
    };

    const script = document.createElement('script');

    script.type = 'application/ld+json';
    script.dataset.gokaasa = 'hotel';
    script.textContent = JSON.stringify(data);

    document.head.appendChild(script);

    return () => script.remove();
  }, [hotel]);
}


// -----------------------------------------------------------------------------
// Page
// -----------------------------------------------------------------------------

export function HotelDetailsPage() {
  const { citySlug, hotelSlug } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();

  const state = useMemo(
    () => parseSearchParams(params),
    [params]
  );

  const today = todayIso();

  const stayProblem = validateStay(state, today);
  const hasStay = !stayProblem;

  const nights = hasStay
    ? nightsBetween(state.checkIn, state.checkOut)
    : 0;

  const { status: authStatus } = useAuth();

  const [hotel, setHotel] = useState(null);
  const [hotelState, setHotelState] = useState('loading');

  const [availability, setAvailability] = useState(null);
  const [availabilityState, setAvailabilityState] = useState('idle');
  const [availabilityError, setAvailabilityError] = useState(null);

  const [retry, setRetry] = useState(0);
  const [editing, setEditing] = useState(false);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [searchDestination, setSearchDestination] = useState(null);
  const [searchDraft, setSearchDraft] = useState(() => ({
    checkIn: state.checkIn,
    checkOut: state.checkOut,
    occupancy: state.occupancy,
  }));

  const [selection, setSelection] = useState(() =>
    readSelection()
  );

  const [offers, setOffers] = useState(null);

  // Rooms can be quoted for a different number of rooms than the search.
  // The quote still comes from the server.
  const [quantity, setQuantity] = useState(
    state.occupancy.length
  );

  useEffect(() => {
    setQuantity(state.occupancy.length);
  }, [state.occupancy.length]);

  useEffect(() => {
    setSearchDraft({
      checkIn: state.checkIn,
      checkOut: state.checkOut,
      occupancy: state.occupancy,
    });
  }, [state.checkIn, state.checkOut, state.occupancy]);

  const effectiveOccupancy =
    quantity === state.occupancy.length
      ? state.occupancy
      : Array.from(
          { length: quantity },
          () => state.occupancy[0]
        );

  // ---------------------------------------------------------------------------
  // Load hotel
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (authStatus === 'loading') return undefined;
    const controller = new AbortController();

    setHotelState('loading');

    discoveryApi
      .hotel(hotelSlug, {
        signal: controller.signal,
      })
      .then((data) => {
        setHotel(data);
        setHotelState('ready');
      })
      .catch((err) => {
        if (controller.signal.aborted) return;

        setHotelState(
          normalizeError(err).status === 404
            ? 'missing'
            : 'error'
        );
      });

    return () => controller.abort();
  }, [hotelSlug, retry, authStatus]);

  useEffect(() => {
    if (!hotel) return;
    setSearchDestination({
      type: 'CITY',
      label: hotel.city,
      destination: slugifyPlace(hotel.city),
      area: null,
      hotelSlug: null,
    });
  }, [hotel]);

  // ---------------------------------------------------------------------------
  // Availability
  // ---------------------------------------------------------------------------

  const occupancyKey = formatOccupancy(
    effectiveOccupancy
  );

  useEffect(() => {
    if (!hasStay) {
      setAvailability(null);
      setAvailabilityState('idle');
      return undefined;
    }

    const controller = new AbortController();

    setAvailabilityState('loading');
    setAvailabilityError(null);

    discoveryApi
      .availability(
        hotelSlug,
        {
          checkIn: state.checkIn,
          checkOut: state.checkOut,
          occ: occupancyKey,
        },
        {
          signal: controller.signal,
        }
      )
      .then((data) => {
        setAvailability(data);
        setAvailabilityState('ready');
      })
      .catch((err) => {
        if (controller.signal.aborted) return;

        setAvailabilityError(
          normalizeError(err).message
        );

        setAvailabilityState('error');
      });

    return () => controller.abort();

    // The request depends only on these inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    hotelSlug,
    state.checkIn,
    state.checkOut,
    occupancyKey,
    hasStay,
    hotelState,
    retry,
  ]);

  useHotelJsonLd(hotel);

  // ---------------------------------------------------------------------------
  // Offers
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (!hotel) return;

    let cancelled = false;

    offerApi
      .list()
      .then((items) => {
        if (!cancelled) {
          setOffers(
            offersForHotel(items, hotel)
          );
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [hotel]);

  // ---------------------------------------------------------------------------
  // Metadata
  // ---------------------------------------------------------------------------

  const cityLabel =
    hotel?.city ??
    titleCase(citySlug ?? '');

  const heroImage =
    hotel?.images?.[0]?.url;

  useDocumentMeta({
    title: hotel
      ? `${hotel.name} ${hotel.city} — Rooms & Prices | Gokaasa`
      : 'Hotel | Gokaasa',

    description: hotel
      ? hotel.description
        ? hotel.description.slice(0, 155)
        : `${hotel.name} in ${hotel.city}: rooms, rates and cancellation policies.`
      : undefined,

    canonicalPath: hotel
      ? `/hotels/${slugifyPlace(hotel.city)}/${hotel.slug}`
      : undefined,

    image: heroImage,
  });

  // ---------------------------------------------------------------------------
  // Stay update
  // ---------------------------------------------------------------------------

  const updateStay = (patch) => {
    setParams(
      stayParams({
        ...state,
        ...patch,
      })
    );
  };

  // ---------------------------------------------------------------------------
  // Rooms
  // ---------------------------------------------------------------------------

  const { bookable, displayRooms, cheapestPerNight, unavailable, featuredOption } = useMemo(() => {
    const rooms = availability?.roomTypes ?? [];
    const isHeldRoom = (room) => !room.available && (room.unavailableReason === 'HELD' || room.isHeld);
    const nextBookable = rooms.filter((room) => room.available);
    const nextDisplayRooms = rooms.filter((room) => room.available || isHeldRoom(room));
    const nextCheapest =
      nextBookable.length > 0
        ? Math.min(
            ...nextBookable.flatMap((room) =>
              room.ratePlans
                .map((plan) => toNumberOrNull(plan.pricePerNight))
                .filter((price) => price !== null),
            ),
          )
        : null;
    const nextUnavailable = rooms.filter((room) => !room.available && !isHeldRoom(room));
    const nextFeatured =
      nextBookable
        .flatMap((room) =>
          (room.ratePlans ?? []).map((plan) => ({
            room,
            plan,
            price: toNumberOrNull(plan.pricePerNight),
          })),
        )
        .filter((item) => item.price !== null)
        .sort((a, b) => a.price - b.price)[0] ?? null;
    return {
      bookable: nextBookable,
      displayRooms: nextDisplayRooms,
      cheapestPerNight: nextCheapest,
      unavailable: nextUnavailable,
      featuredOption: nextFeatured,
    };
  }, [availability?.roomTypes]);

  // ---------------------------------------------------------------------------
  // Select room
  // ---------------------------------------------------------------------------

  const choose = (room, plan) => {
    const next = {
      hotelId: hotel.id,
      hotelSlug: hotel.slug,
      citySlug: slugifyPlace(hotel.city),

      roomTypeId: room.id,
      roomName: room.name,

      ratePlanId: plan.ratePlanId,
      ratePlanName: plan.name,

      mealPlan: plan.mealPlan,
      refundable: plan.refundable,

      checkIn: state.checkIn,
      checkOut: state.checkOut,

      nights,

      rooms: quantity,

      occupancy: effectiveOccupancy.map(
        (r) => ({
          adults: r.adults,
          childAges: r.childAges,
          pets: r.pets || 0,
        })
      ),
      petsCount: effectiveOccupancy.reduce((sum, r) => sum + (r.pets || 0), 0) || state.pets || 0,

      pricePerNightMinor:
        plan.pricePerNight,

      subtotalMinor:
        plan.subtotal,

      discountMinor:
        plan.discount,

      taxesMinor:
        plan.taxes,

      finalAmountMinor:
        plan.finalAmount,

      currency:
        plan.currency ?? 'INR',

      coupon: state.coupon,

      quotedAt:
        new Date().toISOString(),
    };

    saveSelection(next);
    setSelection(next);

    toast.success(
      `${room.name} selected`
    );
  };

  // ---------------------------------------------------------------------------
  // Share
  // ---------------------------------------------------------------------------

  const share = async () => {
    const url = window.location.href;

    try {
      if (navigator.share) {
        await navigator.share({
          title: hotel.name,
          url,
        });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success('Link copied');
      }
    } catch {
      // Cancelled by the user or not permitted.
    }
  };

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  if (hotelState === 'loading') {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <Skeleton className="h-4 w-64" />

        <Skeleton className="h-9 w-96" />

        <Skeleton className="h-[21rem] w-full rounded-[var(--radius-card)]" />

        <Skeleton className="h-40 w-full" />

        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Missing
  // ---------------------------------------------------------------------------

  if (hotelState === 'missing') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          icon={Building2}
          title="We couldn't find this hotel"
          description="The link may be out of date, or the hotel is no longer listed on Gokaasa."
          action={
            <Link
              to={`/hotels?destination=${encodeURIComponent(citySlug ?? '')}`}
              className="text-sm font-medium text-brand-600 hover:underline"
            >
              Back to {cityLabel} hotels
            </Link>
          }
        />
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Error
  // ---------------------------------------------------------------------------

  if (hotelState === 'error') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <Alert
          tone="error"
          title="We couldn't load this hotel right now."
        >
          <span className="flex flex-wrap items-center gap-3">
            Please try again in a moment.

            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                setRetry((r) => r + 1)
              }
            >
              Try again
            </Button>
          </span>
        </Alert>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Safe hotel values
  // ---------------------------------------------------------------------------

  const policies =
    hotel.cancellationPolicies ?? [];

  const location = formatHotelLocation(hotel);
  const mapLatitude = toNumberOrNull(hotel.latitude);
  const mapLongitude = toNumberOrNull(hotel.longitude);
  const mapQuery = mapLatitude !== null && mapLongitude !== null
    ? `${mapLatitude},${mapLongitude}`
    : `${hotel.name}, ${location}`;
  const mapUrl = hotel.locationUrl
    || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;

  const backParams = hasStay ? stayParams(state) : new URLSearchParams();
  backParams.set('destination', slugifyPlace(hotel.city));
  const backToResults = `/hotels?${backParams.toString()}`;

  const submitHotelSearch = (event) => {
    event.preventDefault();
    if (!searchDestination || validateStay(searchDraft, today)) return;

    const nextParams = stayParams({
      ...searchDraft,
      coupon: state.coupon,
    });
    if (searchDestination.destination) nextParams.set('destination', searchDestination.destination);
    if (searchDestination.area) nextParams.set('area', searchDestination.area);

    if (searchDestination.type === 'HOTEL' && searchDestination.hotelSlug) {
      navigate(`/hotels/${searchDestination.destination}/${searchDestination.hotelSlug}?${nextParams.toString()}`);
      return;
    }
    navigate(`/hotels?${nextParams.toString()}`);
  };

  // ---------------------------------------------------------------------------
  // Rating normalization
  // ---------------------------------------------------------------------------

  const guestRating =
    toNumberOrNull(
      hotel.guestRating
    );

  const legacyRatingAverage =
    toNumberOrNull(
      hotel.rating?.average
    );

  const displayRating =
    guestRating !== null
      ? guestRating
      : legacyRatingAverage;

  const displayRatingText =
    formatRating(displayRating);

  const reviewCount =
    toNumberOrNull(
      hotel.reviewCount
    );

  const legacyReviewCount =
    toNumberOrNull(
      hotel.rating?.count
    );

  const displayReviewCount =
    reviewCount !== null
      ? reviewCount
      : legacyReviewCount;

  const formattedReviewCount =
    formatReviewCount(
      displayReviewCount
    );

  const hasRating =
    displayRatingText !== null;

  const hasReviewCount =
    formattedReviewCount !== null;

  const starRating =
    toNumberOrNull(
      hotel.starRating
    );

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="customer-hotel-details pb-16 md:pb-20">
      <div className="hotel-details-container mx-auto max-w-7xl space-y-3 px-3 py-2 sm:space-y-4 sm:px-6 sm:py-3 lg:py-4">

        {/* 1. Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="text-xs text-[var(--text-muted)] sm:text-sm"
        >
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link
                to="/"
                className="hover:text-[var(--text-strong)]"
              >
                Home
              </Link>
            </li>

            <li aria-hidden="true">/</li>

            <li>
              <Link
                to={backToResults}
                className="hover:text-[var(--text-strong)]"
              >
                Hotels in {cityLabel}
              </Link>
            </li>

            <li aria-hidden="true">/</li>

            <li
              aria-current="page"
              className="truncate text-[var(--text-body)]"
            >
              {hotel.name}
            </li>
          </ol>
        </nav>

        <form className="hotel-change-search" onSubmit={submitHotelSearch} aria-label="Change hotel search">
          <DestinationField
            id="hotel-change-destination"
            value={searchDestination}
            onChange={setSearchDestination}
            bare
          />
          <DateRangePicker
            idPrefix="hotel-change-dates"
            min={today}
            checkIn={searchDraft.checkIn}
            checkOut={searchDraft.checkOut}
            onChange={({ checkIn, checkOut }) => setSearchDraft((current) => ({ ...current, checkIn, checkOut }))}
            bare
          />
          <GuestsPopover
            idPrefix="hotel-change-guests"
            rooms={searchDraft.occupancy}
            onChange={(occupancy) => setSearchDraft((current) => ({ ...current, occupancy }))}
            stayNights={nightsBetween(searchDraft.checkIn, searchDraft.checkOut)}
            bare
          />
          <Button type="submit" disabled={!searchDestination || Boolean(validateStay(searchDraft, today))}>
            <Search className="h-4 w-4" aria-hidden="true" /> Search
          </Button>
        </form>

        <div className="hotel-details-primary-card">
        {/* 2-7. Name, location, rating, reviews, wishlist, share */}
        <header className="hotel-details-header flex flex-col gap-2 sm:gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="hotel-details-identity min-w-0 space-y-2">

            <div className="hotel-details-classification flex items-center gap-2">
              {starRating !== null && (
                <span
                  className="flex items-center gap-0.5"
                  aria-label={`${starRating} star hotel`}
                >
                  {Array.from(
                    {
                      length: Math.max(
                        0,
                        Math.round(starRating)
                      ),
                    },
                    (_, i) => (
                      <Star
                        key={i}
                        className="h-3.5 w-3.5 fill-accent-500 text-accent-500"
                        aria-hidden="true"
                      />
                    )
                  )}
                </span>
              )}

              {hotel.propertyType && (
                <Badge tone="neutral">
                  {hotel.propertyTypeName ?? hotel.propertyType.replaceAll('_', ' ').toLowerCase()}
                </Badge>
              )}
              {hotel.petsAllowed && (
                <Badge tone="success" className="gap-1">
                  🐾 Pet friendly
                </Badge>
              )}
            </div>

            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-strong)] sm:text-3xl">
              {hotel.name}
            </h1>

            <div className="hotel-details-location flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                {location}
              </span>
              <a
                href={mapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
              >
                View on map <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>

            {/* Safe rating section */}
            {hasRating && (
              <p className="hotel-details-rating flex items-center gap-2 text-sm">
                <span
                  className="grid h-7 min-w-7 place-items-center rounded-md bg-brand-600 px-1.5 font-semibold text-white"
                  aria-label={`Rating ${displayRatingText} out of 5`}
                >
                  {displayRatingText}
                </span>

                <a
                  href="#reviews"
                  className="text-[var(--text-body)] hover:underline"
                >
                  {guestRating !== null
                    ? displayReviewCount !== null &&
                      displayReviewCount > 0
                      ? `${formattedReviewCount} guest reviews`
                      : 'Guest rating'
                    : hasReviewCount
                      ? `${formattedReviewCount} Gokaasa review${
                          displayReviewCount === 1
                            ? ''
                            : 's'
                        }`
                      : 'Gokaasa rating'}
                </a>
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <WishlistButton
              hotelId={hotel.id}
              initial={hotel.isWishlisted}
              hotelName={hotel.name}
              variant="button"
            />

            <Button
              variant="secondary"
              onClick={share}
            >
              <Share2
                className="h-4 w-4"
                aria-hidden="true"
              />

              Share
            </Button>
          </div>
        </header>

        {/* 8. Gallery and immediately bookable room summary */}
        <div className="hotel-details-hero-grid">
          <PublicGallery
            images={hotel.images ?? []}
            name={hotel.name}
            compact
          />

          <aside className="hotel-booking-snapshot" aria-label="Best available room">
            {featuredOption ? (
              <>
                <div>
                  <p className="hotel-booking-eyebrow">Best available stay</p>
                  <h2>{featuredOption.room.name}</h2>
                  <p className="hotel-booking-capacity">
                    Fits up to {featuredOption.room.maxAdults} adult{featuredOption.room.maxAdults === 1 ? '' : 's'}
                    {featuredOption.room.maxChildren > 0
                      ? ` and ${featuredOption.room.maxChildren} ${featuredOption.room.maxChildren === 1 ? 'child' : 'children'}`
                      : ''}
                  </p>
                </div>

                <div className="hotel-booking-benefits">
                  <span>{featuredOption.plan.mealPlanName ?? featuredOption.plan.mealPlan?.replaceAll('_', ' ').toLowerCase() ?? 'Room rate'}</span>
                  <span>{featuredOption.plan.refundable ? 'Refundable option' : 'Non-refundable'}</span>
                  <span>{shortDate(state.checkIn)} → {shortDate(state.checkOut)} · {nights} Night{nights === 1 ? '' : 's'}</span>
                </div>

                <div className="hotel-booking-price">
                  <span>Per night</span>
                  <p>{formatMoney(featuredOption.plan.pricePerNight)} <small>/ night</small></p>
                  <span>{formatMoney(featuredOption.plan.finalAmount)} total for your stay</span>
                </div>

                <Button
                  type="button"
                  onClick={() => choose(featuredOption.room, featuredOption.plan)}
                  variant={selection?.roomTypeId === featuredOption.room.id && selection?.ratePlanId === featuredOption.plan.ratePlanId ? 'secondary' : 'primary'}
                  className="w-full"
                >
                  {selection?.roomTypeId === featuredOption.room.id && selection?.ratePlanId === featuredOption.plan.ratePlanId ? 'Room selected' : 'Select this room'}
                </Button>

                <a href="#rooms" className="hotel-booking-more">View all room options</a>
              </>
            ) : (
              <>
                <div>
                  <p className="hotel-booking-eyebrow">Plan your stay</p>
                  <h2>See rooms and live prices</h2>
                  <p className="hotel-booking-capacity">Choose valid dates and guests to view availability.</p>
                </div>
                <a href="#rooms" className="hotel-booking-more hotel-booking-more-primary">Choose dates and guests</a>
              </>
            )}
          </aside>
        </div>

        <div className="hotel-details-info-grid">
        {/* 9. Overview */}
        <section
          id="overview"
          aria-labelledby="overview-heading"
          className="hotel-detail-panel hotel-overview-panel grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start"
        >
          <div className="space-y-3">
            <h2
              id="overview-heading"
              className="text-lg font-semibold text-[var(--text-strong)]"
            >
              About this hotel
            </h2>

            {hotel.description ? (
              <div>
                <p className={`whitespace-pre-line text-sm leading-5 text-[var(--text-body)] ${descriptionExpanded ? '' : 'line-clamp-2'}`}>
                  {hotel.description}
                </p>

                {hotel.description.length > 260 && (
                  <button
                    type="button"
                    className="mt-1.5 text-sm font-semibold text-brand-700 hover:underline"
                    onClick={() => setDescriptionExpanded((value) => !value)}
                    aria-expanded={descriptionExpanded}
                  >
                    {descriptionExpanded ? 'Show less' : 'Show more'}
                  </button>
                )}
              </div>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">
                The hotel has not added a description yet.
              </p>
            )}

            <div className="hotel-overview-extra !border-t-0 !pt-2">
              <div className="flex flex-col gap-1 rounded-md border border-[var(--border-subtle,#e2e8f0)] bg-[var(--surface-muted,#f8fafc)] px-3 py-2 text-xs">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success-600" aria-hidden="true" />
                  <div className="min-w-0 flex-1 leading-snug">
                    <strong className="font-semibold text-[var(--text-strong)]">Cancellation: </strong>
                    <span className="text-[var(--text-body)]">
                      {policies[0]?.summary ?? 'Terms are shown with each available room rate.'}
                    </span>
                  </div>
                </div>

                {policies[0]?.summary && (
                  <div className="flex items-center gap-1.5 pl-6 text-[11px] leading-tight text-[var(--text-muted)]">
                    <Info className="h-3 w-3 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    <span>Some rooms and rates may have different cancellation terms. Check the room for details.</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <dl className="hotel-overview-facts grid grid-cols-3 gap-2 self-start rounded-[var(--radius-card)] bg-[var(--surface-muted)] p-2.5 text-xs">
            {hotel.checkInTime && (
              <div>
                <dt className="text-[var(--text-muted)]">
                  Check-in
                </dt>

                <dd className="font-medium text-[var(--text-strong)]">
                  {formatTime12Hour(hotel.checkInTime)}
                </dd>
              </div>
            )}

            {hotel.checkOutTime && (
              <div>
                <dt className="text-[var(--text-muted)]">
                  Check-out
                </dt>

                <dd className="font-medium text-[var(--text-strong)]">
                  {formatTime12Hour(hotel.checkOutTime)}
                </dd>
              </div>
            )}

            {hotel.propertyType && (
              <div>
                <dt className="text-[var(--text-muted)]">
                  Property type
                </dt>

                <dd className="font-medium capitalize text-[var(--text-strong)]">
                  {hotel.propertyTypeName ?? hotel.propertyType.replaceAll('_', ' ').toLowerCase()}
                </dd>
              </div>
            )}
          </dl>
        </section>

        {/* 10. Amenities */}
        <section
          id="amenities"
          aria-labelledby="amenities-heading"
          className="hotel-detail-panel space-y-3"
        >
          <h2
            id="amenities-heading"
            className="text-lg font-semibold text-[var(--text-strong)]"
          >
            Hotel amenities
          </h2>

          <AmenityGroups
            amenities={hotel.amenities ?? []}
          />
        </section>

        </div>
        </div>

        {/* 11. Available rooms */}
        <section
          id="rooms"
          aria-labelledby="rooms-heading"
          className="hotel-detail-section space-y-4"
        >
          <div className="rooms-section-toolbar flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2
                id="rooms-heading"
                className="text-lg font-semibold text-[var(--text-strong)]"
              >
                Available rooms
              </h2>

              {hasStay ? (
                <p className="flex flex-wrap items-center gap-x-2 text-sm text-[var(--text-muted)]">
                  <Calendar
                    className="h-3.5 w-3.5"
                    aria-hidden="true"
                  />

                  {shortDate(state.checkIn)}
                  {' → '}
                  {shortDate(state.checkOut)}
                  {' · '}
                  {nights} Night
                  {nights === 1 ? '' : 's'}
                  {' · '}

                  <Users
                    className="h-3.5 w-3.5"
                    aria-hidden="true"
                  />

                  {summarizeOccupancy(
                    effectiveOccupancy
                  )}
                </p>
              ) : (
                <p className="text-sm text-[var(--text-muted)]">
                  Choose dates and guests to see rooms
                  and prices.
                </p>
              )}
            </div>

            <div className="rooms-section-actions">
              {hasStay && (
                <div className="rooms-quantity-control">
                  <span>Rooms</span>
                  <div className="rooms-stepper">
                    <button
                      type="button"
                      aria-label="Fewer rooms"
                      disabled={quantity <= 1}
                      onClick={() => setQuantity((q) => q - 1)}
                    >
                      −
                    </button>
                    <span aria-live="polite">{quantity}</span>
                    <button
                      type="button"
                      aria-label="More rooms"
                      disabled={quantity >= 8}
                      onClick={() => setQuantity((q) => q + 1)}
                    >
                      +
                    </button>
                  </div>
                </div>
              )}

              <Button
                variant="secondary"
                size="sm"
                onClick={() => setEditing((e) => !e)}
                aria-expanded={editing}
              >
                {hasStay ? 'Change dates or guests' : 'Choose dates'}
              </Button>
            </div>
          </div>

          {(editing || !hasStay) && (
            <div className="rooms-search-editor grid gap-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 md:grid-cols-[1.4fr_1fr] md:items-start">
              <DateRangePicker
                idPrefix="details"
                min={today}
                checkIn={state.checkIn}
                checkOut={state.checkOut}
                onChange={({
                  checkIn,
                  checkOut,
                }) => {
                  if (checkIn && checkOut) {
                    updateStay({
                      checkIn,
                      checkOut,
                    });
                  } else if (checkIn) {
                    updateStay({
                      checkIn,
                      checkOut: null,
                    });
                  }
                }}
              />

              <GuestsPopover
                idPrefix="details"
                rooms={state.occupancy}
                onChange={(occupancy) =>
                  updateStay({ occupancy })
                }
              />

              {stayProblem && (
                <p className="text-sm text-danger-600 md:col-span-2">
                  {stayProblem}
                </p>
              )}
            </div>
          )}

          {hasStay &&
            availabilityState === 'loading' && (
              <div
                className="space-y-4"
                aria-label="Checking room availability"
              >
                <Skeleton className="h-64 w-full rounded-[var(--radius-card)]" />
                <Skeleton className="h-64 w-full rounded-[var(--radius-card)]" />
              </div>
            )}

          {hasStay &&
            availabilityState === 'error' && (
              <Alert
                tone="error"
                title="We couldn't check rooms right now."
              >
                <span className="flex flex-wrap items-center gap-3">
                  {availabilityError}

                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setRetry((r) => r + 1)
                    }
                  >
                    <RefreshCw
                      className="h-3.5 w-3.5"
                      aria-hidden="true"
                    />

                    Try again
                  </Button>
                </span>
              </Alert>
            )}

          {hasStay &&
            availabilityState === 'ready' &&
            displayRooms.length === 0 && (
              <Alert
                tone="warning"
                title="This hotel is no longer available for your selected dates."
              >
                Try different dates or fewer guests.
                The rooms below show why each one is
                unavailable.
              </Alert>
            )}

          {hasStay &&
            availabilityState === 'ready' &&
            displayRooms.length > 0 && (
              <ul
                className="space-y-4"
                aria-label="Rooms available for your dates"
              >
                {displayRooms.map((room) => (
                  <li key={room.id}>
                    <RoomCard
                      room={room}
                      nights={nights}
                      rooms={quantity}
                      selection={selection}
                      onSelect={choose}
                    />
                  </li>
                ))}
              </ul>
            )}

          {hasStay &&
            availabilityState === 'ready' &&
            unavailable.length > 0 && (
              <UnavailableRooms
                rooms={unavailable}
              />
            )}
        </section>

        {/* Offers are secondary to room selection, so they follow the available rooms. */}
        {offers && offers.length > 0 && (
          <section
            id="offers"
            aria-labelledby="offers-heading"
            className="hotel-detail-section space-y-3"
          >
            <h2
              id="offers-heading"
              className="text-lg font-semibold text-[var(--text-strong)]"
            >
              Available offers
            </h2>

            <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {offers.map((offer) => (
                <OfferCard
                  key={offer.id}
                  offer={offer}
                  compact
                  dense
                  showUse={false}
                />
              ))}
            </div>
          </section>
        )}

        {/* 14. Reviews */}
        <HotelReviewsSection
          hotelRef={hotel.slug}
          rating={hotel.rating}
        />

        {/* 16. Similar hotels */}
        {hotel.similarHotels?.length > 0 && (
          <section
            id="similar"
            aria-labelledby="similar-heading"
            className="hotel-detail-section space-y-3"
          >
            <h2
              id="similar-heading"
              className="text-lg font-semibold text-[var(--text-strong)]"
            >
              Other hotels in {hotel.city}
            </h2>

            <div className="grid gap-4 md:grid-cols-2">
              {hotel.similarHotels.map(
                (similar) => (
                  <HotelCard
                    key={similar.id}
                    hotel={similar}
                    state={
                      hasStay
                        ? state
                        : null
                    }
                  />
                )
              )}
            </div>
          </section>
        )}

        <p className="text-xs text-[var(--text-muted)]">
          Last updated{' '}
          {formatDateTime(hotel.updatedAt)}.
        </p>
      </div>

      {/* Mobile-only teaser CTA */}
      {!(
        selection &&
        selection.hotelId === hotel.id
      ) &&
        hasStay &&
        availabilityState === 'ready' &&
        bookable.length > 0 && (
          <div className="mobile-booking-action-bar fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--surface-card)]/97 shadow-lg backdrop-blur md:hidden">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <p className="text-sm">
                {cheapestPerNight !== null ? (
                  <>
                    <span className="font-semibold text-[var(--text-strong)]">
                      {formatMoney(
                        cheapestPerNight
                      )}
                    </span>

                    <span className="text-[var(--text-muted)]">
                      {' '}
                      / night
                    </span>
                  </>
                ) : (
                  <span className="text-[var(--text-muted)]">
                    Price unavailable
                  </span>
                )}
              </p>

              <Button
                type="button"
                onClick={() => document.getElementById('rooms')?.scrollIntoView({ behavior: 'smooth' })}
              >
                View Rooms
              </Button>
            </div>
          </div>
        )}

      {selection &&
        selection.hotelId === hotel.id && (
          <SelectionBar
            selection={selection}
            onClear={() => {
              clearSelection();
              setSelection(null);
            }}
          />
        )}
    </div>
  );
}
