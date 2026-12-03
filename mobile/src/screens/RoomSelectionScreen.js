import { useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../components/ScreenContainer.js';
import { LoadingView } from '../components/LoadingView.js';
import { ErrorView } from '../components/ErrorView.js';
import { EmptyState } from '../components/EmptyState.js';
import { AppButton } from '../components/AppButton.js';
import { StatusBadge } from '../components/StatusBadge.js';
import { FadeSlideIn } from '../components/FadeSlideIn.js';
import { StaySearchBar } from '../components/StaySearchBar.js';
import { hotelsApi } from '../api/hotelsApi.js';
import { bookingsApi } from '../api/bookingsApi.js';
import { resolveImageUrl } from '../utils/imageUrl.js';
import { formatOccupancy, formatMoneyMinor, nightsBetween } from '../utils/format.js';
import { MEAL_PLAN_LABEL, BED_TYPE_LABEL } from '../constants/booking.js';
import { useAuth } from '../context/AuthContext.js';
import { useBookingSearch } from '../context/BookingSearchContext.js';
import { colors } from '../theme/colors.js';
import { radius, shadow, spacing, typography } from '../theme/spacing.js';

const CONTENT_PADDING = spacing.md;

const UNAVAILABLE_TEXT = {
  HELD: 'Currently unavailable · Held by another',
  SOLD_OUT: 'Sold out for these dates',
  CAPACITY: 'Does not fit your party',
  CLOSED: 'Closed for these dates',
  STAY_LENGTH: 'Not available for this length of stay',
  NO_RATES: 'No rates available for these dates',
};

/** One meta fact about a room (size, bed, view, occupancy) -- icon + text, wraps on narrow screens so
 * nothing clips when a room has every one of these facts at once. */
function MetaItem({ icon, text }) {
  return (
    <View style={styles.metaItem}>
      <Ionicons name={icon} size={13} color={colors.brand600} />
      <Text style={styles.caption}>{text}</Text>
    </View>
  );
}

function BreakdownRow({ label, value, tone, strong }) {
  return (
    <View style={styles.breakdownRow}>
      <Text style={[styles.caption, strong && styles.breakdownStrongLabel]}>{label}</Text>
      <Text style={[styles.caption, tone === 'success' && styles.successText, strong && styles.breakdownStrongValue]}>{value}</Text>
    </View>
  );
}

/**
 * Each rate plan compared side by side: what it includes, its real refund rule (from the plan's own
 * cancellationPolicy, never guessed from `refundable` alone), and an expandable price breakdown -- mirrors
 * the website's RoomOffers.jsx#RatePlanRow field-for-field, including the exact free-cancellation
 * definition (refundable AND a policy AND not non-refundable AND a full 100% refund window).
 */
function RatePlanRow({ plan, onSelect, isSelecting, disabled, isHeld }) {
  const [open, setOpen] = useState(false);
  const cancelText = plan.cancellationPolicy?.description ?? 'Cancellation terms are not set for this rate.';
  const freeCancel = plan.refundable && plan.cancellationPolicy && !plan.cancellationPolicy.isNonRefundable && plan.cancellationPolicy.refundPercent === 100;
  const discountPercent = plan.discount > 0 ? Math.round((plan.discount / plan.subtotal) * 100) : null;

  return (
    <View style={styles.planRow}>
      <View style={styles.planHeaderRow}>
        <Text style={styles.planName}>{plan.name}</Text>
        <StatusBadge label={MEAL_PLAN_LABEL[plan.mealPlan] ?? 'Room only'} tone="brand" />
      </View>

      <View style={styles.badgeRow}>
        {plan.refundable ? (
          freeCancel ? <StatusBadge label="Free cancellation" tone="success" /> : <StatusBadge label="Partly refundable" tone="neutral" />
        ) : (
          <StatusBadge label="Non-refundable" tone="danger" />
        )}
        {discountPercent > 0 && <StatusBadge label={`${discountPercent}% OFF`} tone="premium" />}
      </View>
      <Text style={styles.cancelText}>{cancelText}</Text>

      <View style={styles.priceFooter}>
        <View style={styles.flex1}>
          <View style={styles.priceRow}>
            <Text style={styles.price}>{formatMoneyMinor(plan.pricePerNight)}</Text>
            <Text style={styles.caption}> / night</Text>
          </View>
          <Text style={styles.caption}>
            {plan.nights} night{plan.nights === 1 ? '' : 's'}{plan.rooms > 1 ? ` · ${plan.rooms} rooms` : ''} · {formatMoneyMinor(plan.finalAmount)} total
          </Text>
        </View>
        {isHeld ? (
          <AppButton title="Held by another" size="sm" disabled style={styles.selectButton} />
        ) : (
          <AppButton
            title="Select"
            size="sm"
            loading={isSelecting}
            disabled={disabled}
            onPress={() => onSelect(plan)}
            style={styles.selectButton}
          />
        )}
      </View>

      <Pressable style={styles.breakdownToggle} onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={14} color={colors.brand600} />
        <Text style={styles.breakdownToggleText}>Price breakdown</Text>
      </Pressable>
      {open && (
        <View style={styles.breakdown}>
          <BreakdownRow label={`Room charge (${plan.nights} night${plan.nights === 1 ? '' : 's'})`} value={formatMoneyMinor(plan.subtotal)} />
          {plan.discount > 0 && <BreakdownRow label="Discount" value={`−${formatMoneyMinor(plan.discount)}`} tone="success" />}
          <BreakdownRow label="Taxes" value={formatMoneyMinor(plan.taxes)} />
          <BreakdownRow label="Total" value={formatMoneyMinor(plan.finalAmount)} strong />
        </View>
      )}
    </View>
  );
}

/** One room type: its own photo gallery (with the same dots/count treatment as HotelDetailsScreen, for a
 * consistent gallery language across the app), real facts (size, bed, view, occupancy, amenities), and
 * every sellable rate plan. */
function RoomCard({ room, onSelect, selectingPlanId }) {
  const { width } = useWindowDimensions();
  const cardWidth = width - CONTENT_PADDING * 2;
  const [activeImage, setActiveImage] = useState(0);
  const images = room.images?.length ? room.images : [null];
  const scarce = room.availableRooms > 0 && room.availableRooms <= 3;
  const isHeld = !room.available && (room.unavailableReason === 'HELD' || room.isHeld);

  return (
    <View style={[styles.roomCard, isHeld && styles.roomCardHeld]}>
      <View>
        <FlatList
          data={images}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(img, i) => img?.id ?? `ph-${i}`}
          onMomentumScrollEnd={(e) => setActiveImage(Math.round(e.nativeEvent.contentOffset.x / cardWidth))}
          renderItem={({ item }) => (
            <Image source={resolveImageUrl(item?.url) ? { uri: resolveImageUrl(item.url) } : undefined} style={[styles.roomImage, { width: cardWidth }]} contentFit="cover" placeholder={{ color: colors.surfaceMuted }} />
          )}
        />
        {images.length > 1 && (
          <View style={styles.dotsRow} pointerEvents="none">
            {images.map((_, i) => (
              <View key={i} style={[styles.dot, i === activeImage && styles.dotActive]} />
            ))}
          </View>
        )}
      </View>

      <View style={styles.roomBody}>
        {isHeld && (
          <View style={styles.heldBanner}>
            <Ionicons name="time-outline" size={14} color={colors.warning700} />
            <Text style={styles.heldBannerText}>Currently unavailable · Held by another</Text>
          </View>
        )}

        <Text style={styles.roomName}>{room.name}</Text>
        <View style={styles.metaRow}>
          {room.roomSizeSqm != null && <MetaItem icon="resize-outline" text={`${room.roomSizeSqm} m²`} />}
          {room.bedType && <MetaItem icon="bed-outline" text={`${BED_TYPE_LABEL[room.bedType] ?? room.bedType}${room.bedCount > 1 ? ` × ${room.bedCount}` : ''}`} />}
          {room.view && <MetaItem icon="eye-outline" text={room.view} />}
          <MetaItem icon="people-outline" text={`Up to ${room.maxAdults} adult${room.maxAdults === 1 ? '' : 's'}${room.maxChildren > 0 ? `, ${room.maxChildren} child${room.maxChildren === 1 ? '' : 'ren'}` : ''}`} />
        </View>

        {room.amenities?.length > 0 && (
          <View style={styles.amenitiesRow}>
            {room.amenities.slice(0, 6).map((a) => (
              <View key={a.code} style={styles.amenityItem}>
                <Ionicons name="checkmark" size={12} color={colors.success600} />
                <Text style={styles.caption}>{a.name}</Text>
              </View>
            ))}
          </View>
        )}

        {scarce && !isHeld && <StatusBadge label={`Only ${room.availableRooms} room${room.availableRooms === 1 ? '' : 's'} left`} tone="warning" />}

        {room.ratePlans?.length > 0 ? (
          room.ratePlans.map((plan) => {
            const targetId = `${room.id}:${plan.ratePlanId}`;
            const isSelecting = selectingPlanId === targetId;
            const disabled = Boolean(selectingPlanId && !isSelecting);
            return (
              <RatePlanRow
                key={plan.ratePlanId}
                plan={plan}
                onSelect={(p) => onSelect(room, p)}
                isSelecting={isSelecting}
                disabled={disabled}
                isHeld={isHeld}
              />
            );
          })
        ) : isHeld ? (
          <View style={styles.heldNoticeRow}>
            <Text style={styles.caption}>Another guest is currently holding this room. If their reservation is not completed, it will become available again.</Text>
            <AppButton title="Held by another" size="sm" disabled style={styles.selectButton} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Real, date/occupancy-aware availability -- the exact API the website's hotel-details page uses.
 * Selecting a rate plan creates a REAL hold through the existing booking-hold service; nothing about
 * price or availability is computed here.
 */
export default function RoomSelectionScreen({ route, navigation }) {
  const { hotelId, hotelSlug, hotelName, checkIn, checkOut, occupancy } = route.params ?? {};
  const { isAuthenticated } = useAuth();
  const searchCtx = useBookingSearch();
  const [state, setState] = useState({ status: 'loading', data: null, error: null });
  const [selectingPlanId, setSelectingPlanId] = useState(null);

  // Local stay state — updated when user taps Apply on the StaySearchBar
  const [stayCheckIn, setStayCheckIn] = useState(checkIn ?? searchCtx.checkIn);
  const [stayCheckOut, setStayCheckOut] = useState(checkOut ?? searchCtx.checkOut);
  const [stayOccupancy, setStayOccupancy] = useState(occupancy ?? searchCtx.rooms);

  const nights = nightsBetween(stayCheckIn, stayCheckOut);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading', data: null, error: null });
    hotelsApi
      .availability(hotelSlug, { checkIn: stayCheckIn, checkOut: stayCheckOut, occ: formatOccupancy(stayOccupancy) })
      .then((data) => !cancelled && setState({ status: 'ready', data, error: null }))
      .catch((err) => !cancelled && setState({ status: 'error', data: null, error: err.message }));
    return () => {
      cancelled = true;
    };
  }, [hotelSlug, stayCheckIn, stayCheckOut, stayOccupancy]);

  const handleSearchApply = (newCheckIn, newCheckOut, newOccupancy) => {
    setStayCheckIn(newCheckIn);
    setStayCheckOut(newCheckOut);
    setStayOccupancy(newOccupancy);
    searchCtx.setStay({ checkIn: newCheckIn, checkOut: newCheckOut, rooms: newOccupancy });
  };

  const selectRatePlan = async (room, plan) => {
    if (selectingPlanId) return;
    if (!isAuthenticated) {
      navigation.navigate('Auth', { screen: 'Login' });
      return;
    }
    const targetId = `${room.id}:${plan.ratePlanId}`;
    setSelectingPlanId(targetId);
    try {
      const hold = await bookingsApi.createHold({
        hotelId,
        roomTypeId: room.id,
        ratePlanId: plan.ratePlanId,
        checkIn: stayCheckIn,
        checkOut: stayCheckOut,
        rooms: stayOccupancy.length,
        occupancy: stayOccupancy,
      });
      navigation.navigate('Booking', { holdId: hold.id, hotelName, roomName: room.name, planName: plan.name });
    } catch (err) {
      Alert.alert('Unable to reserve', err.message || 'Room could not be held. Please try again.');
    } finally {
      setSelectingPlanId(null);
    }
  };

  // First load — show full-screen spinner (no data yet, bar can't show meaningfully)
  if (state.status === 'loading' && !state.data) return <LoadingView label="Checking real availability…" />;
  if (state.status === 'error' && !state.data) return <ErrorView message={state.error} onRetry={() => navigation.replace('RoomSelection', route.params)} />;

  const isRefetching = state.status === 'loading';
  const isHeldRoom = (r) => !r.available && (r.unavailableReason === 'HELD' || r.isHeld);
  const displayRooms = (state.data?.roomTypes ?? []).filter((r) => r.available || isHeldRoom(r));
  const otherUnavailable = (state.data?.roomTypes ?? []).filter((r) => !r.available && !isHeldRoom(r));

  return (
    <ScreenContainer edges={['bottom']}>
      {/* ── Stay search bar — top of screen, always visible ── */}
      <StaySearchBar
        checkIn={stayCheckIn}
        checkOut={stayCheckOut}
        occupancy={stayOccupancy}
        hotelName={hotelName}
        onApply={handleSearchApply}
      />

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.subtitle}>{hotelName} · {nights} night{nights === 1 ? '' : 's'}</Text>

        {isRefetching && (
          <View style={styles.refetchRow}>
            <Ionicons name="refresh-outline" size={14} color={colors.brand600} />
            <Text style={styles.refetchText}>Checking availability…</Text>
          </View>
        )}

        {!isRefetching && displayRooms.length === 0 && (
          <EmptyState icon="bed-outline" title="No rooms available" message="Try different dates or go back to results." />
        )}

        {!isRefetching && displayRooms.map((room, index) => (
          <FadeSlideIn key={room.id} delay={index * 60}>
            <RoomCard room={room} onSelect={selectRatePlan} selectingPlanId={selectingPlanId} />
          </FadeSlideIn>
        ))}

        {!isRefetching && otherUnavailable.length > 0 && (
          <View style={styles.unavailableBlock}>
            <Text style={styles.sectionTitle}>{otherUnavailable.length} other room type{otherUnavailable.length === 1 ? '' : 's'} not available</Text>
            {otherUnavailable.map((room) => (
              <View key={room.id} style={styles.unavailableRow}>
                <Ionicons name="close-circle-outline" size={14} color={colors.textMuted} />
                <Text style={[styles.caption, styles.flex1]}>{room.name}</Text>
                <Text style={styles.caption}>{UNAVAILABLE_TEXT[room.unavailableReason] ?? 'Not available'}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
  subtitle: { ...typography.caption, color: colors.textMuted },
  refetchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  refetchText: { ...typography.caption, color: colors.brand600 },
  flex1: { flex: 1 },
  roomCard: { backgroundColor: colors.surfaceCard, borderRadius: radius.card, overflow: 'hidden', borderWidth: 1, borderColor: colors.borderSubtle, ...shadow.card },
  roomCardHeld: { borderColor: 'rgba(217, 119, 6, 0.35)' },
  heldBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    backgroundColor: 'rgba(217, 119, 6, 0.08)',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: 'rgba(217, 119, 6, 0.25)',
  },
  heldBannerText: {
    ...typography.caption,
    fontWeight: '600',
    color: colors.warning700,
  },
  heldNoticeRow: {
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    gap: spacing.sm,
  },
  roomImage: { height: 135, backgroundColor: colors.surfaceMuted },
  dotsRow: { position: 'absolute', bottom: spacing.xs, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 4 },
  dot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: 'rgba(255,255,255,0.55)' },
  dotActive: { backgroundColor: colors.white, width: 7, height: 5, borderRadius: 2.5 },
  roomBody: { padding: spacing.md, gap: 6 },
  roomName: { ...typography.bodyStrong, fontSize: 16, lineHeight: 22, color: colors.textStrong },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: 3 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  caption: { ...typography.caption, color: colors.textMuted },
  successText: { color: colors.success600 },
  amenitiesRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: 3 },
  amenityItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  planRow: { gap: 3, paddingTop: spacing.sm, marginTop: 4, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  planHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
  planName: { ...typography.bodyStrong, fontSize: 14, lineHeight: 19, color: colors.textStrong },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 2 },
  cancelText: { ...typography.caption, fontSize: 11, lineHeight: 15, color: colors.textMuted, marginTop: 1 },
  priceFooter: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.sm, marginTop: 4 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline' },
  price: { ...typography.bodyStrong, fontSize: 18, lineHeight: 24, color: colors.textStrong },
  selectButton: { minWidth: 78 },
  breakdownToggle: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 3, alignSelf: 'flex-start' },
  breakdownToggleText: { ...typography.captionStrong, fontSize: 11, color: colors.brand600 },
  breakdown: { marginTop: 3, gap: 2 },
  breakdownRow: { flexDirection: 'row', justifyContent: 'space-between' },
  breakdownStrongLabel: { ...typography.captionStrong, color: colors.textStrong },
  breakdownStrongValue: { ...typography.captionStrong, color: colors.textStrong },
  unavailableBlock: { padding: spacing.md, backgroundColor: colors.surfaceMuted, borderRadius: radius.card, gap: spacing.xs },
  unavailableRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sectionTitle: { ...typography.bodyStrong, color: colors.textStrong },
});
