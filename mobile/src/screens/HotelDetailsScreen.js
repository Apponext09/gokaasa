import { useEffect, useRef, useState } from 'react';
import { FlatList, Linking, Pressable, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../components/ScreenContainer.js';
import { LoadingView } from '../components/LoadingView.js';
import { ErrorView } from '../components/ErrorView.js';
import { AppButton } from '../components/AppButton.js';
import { StarRating } from '../components/StarRating.js';
import { StatusBadge } from '../components/StatusBadge.js';
import { SectionHeader } from '../components/SectionHeader.js';
import { HotelCard } from '../components/HotelCard.js';
import { FadeSlideIn } from '../components/FadeSlideIn.js';
import { StaySearchBar } from '../components/StaySearchBar.js';
import { HotelReviewsSection } from '../components/HotelReviewsSection.js';
import { hotelsApi } from '../api/hotelsApi.js';
import { api, PRODUCTION_API_URL } from '../api/client.js';
import { resolveImageUrl } from '../utils/imageUrl.js';
import { useAuth } from '../context/AuthContext.js';
import { useWishlist } from '../context/WishlistContext.js';
import { useBookingSearch } from '../context/BookingSearchContext.js';
import { PROPERTY_TYPE_LABEL } from '../constants/booking.js';
import { todayIso, addDaysIso, formatTime12Hour, slugifyPlace } from '../utils/format.js';
import { colors } from '../theme/colors.js';
import { radius, shadow, spacing, typography } from '../theme/spacing.js';

export default function HotelDetailsScreen({ route, navigation }) {
  const { idOrSlug, checkIn, checkOut, occupancy } = route.params ?? {};
  const { isAuthenticated } = useAuth();
  const { isWishlisted, toggle } = useWishlist();
  const searchCtx = useBookingSearch();
  const [state, setState] = useState({ status: 'loading', hotel: null, error: null });
  const { width } = useWindowDimensions();
  const [activeImage, setActiveImage] = useState(0);
  const galleryRef = useRef(null);

  // Local stay state — initialized from route params or persistent search context
  const defaultCheckIn = checkIn ?? searchCtx.checkIn ?? addDaysIso(todayIso(), 1);
  const defaultCheckOut = checkOut ?? searchCtx.checkOut ?? addDaysIso(todayIso(), 2);
  const defaultOccupancy = occupancy ?? searchCtx.rooms ?? [{ adults: 2, childAges: [] }];
  const [stayCheckIn, setStayCheckIn] = useState(defaultCheckIn);
  const [stayCheckOut, setStayCheckOut] = useState(defaultCheckOut);
  const [stayOccupancy, setStayOccupancy] = useState(defaultOccupancy);

  // Keep in sync with context if params were omitted (e.g. from Wishlist)
  useEffect(() => {
    if (!checkIn && searchCtx.checkIn) setStayCheckIn(searchCtx.checkIn);
    if (!checkOut && searchCtx.checkOut) setStayCheckOut(searchCtx.checkOut);
    if (!occupancy && searchCtx.rooms) setStayOccupancy(searchCtx.rooms);
  }, [checkIn, checkOut, occupancy, searchCtx.checkIn, searchCtx.checkOut, searchCtx.rooms]);

  useEffect(() => {
    hotelsApi
      .hotel(idOrSlug)
      .then((hotel) => setState({ status: 'ready', hotel, error: null }))
      .catch((err) => setState({ status: 'error', hotel: null, error: err.message }));
  }, [idOrSlug]);

  if (state.status === 'loading') return <LoadingView label="Loading hotel…" />;
  if (state.status === 'error') return <ErrorView message={state.error} onRetry={() => navigation.replace('HotelDetails', route.params)} />;

  const hotel = state.hotel;
  const address = [hotel.addressLine, hotel.area, hotel.city, hotel.state].filter(Boolean).join(', ');
  const wishlisted = isAuthenticated ? isWishlisted(hotel.id) : Boolean(hotel.isWishlisted);
  const ratingValue = hotel.guestRating ?? hotel.rating?.average ?? null;
  const ratingCount = hotel.guestRating != null ? hotel.reviewCount : hotel.rating?.count;
  const images = hotel.images?.length ? hotel.images : [null];

  const goToRooms = () => {
    navigation.navigate('RoomSelection', {
      hotelId: hotel.id,
      hotelSlug: hotel.slug,
      hotelName: hotel.name,
      checkIn: stayCheckIn,
      checkOut: stayCheckOut,
      occupancy: stayOccupancy,
    });
  };

  const handleSearchApply = (newCheckIn, newCheckOut, newOccupancy) => {
    setStayCheckIn(newCheckIn);
    setStayCheckOut(newCheckOut);
    setStayOccupancy(newOccupancy);
    searchCtx.setStay({ checkIn: newCheckIn, checkOut: newCheckOut, rooms: newOccupancy });
  };

  const handleShare = async () => {
    const rawBase = api?.defaults?.baseURL || PRODUCTION_API_URL;
    const webOrigin = String(rawBase).replace(/\/api\/?$/i, '').replace(/\/+$/, '');
    const citySlug = slugifyPlace(hotel.city);
    const hotelPath = citySlug && hotel.slug ? `/hotels/${citySlug}/${hotel.slug}` : `/hotels/${hotel.slug}`;
    const url = `${webOrigin}${hotelPath}`;
    try {
      await Share.share({
        title: hotel.name,
        message: `${hotel.name}${hotel.city ? `, ${hotel.city}` : ''} — ${url}`,
        url,
      });
    } catch {
      // Cancelled by the user or unavailable on this device.
    }
  };

  return (
    <ScreenContainer edges={['bottom']}>
      {/* ── Stay search bar — above the gallery, full-width at top ── */}
      <StaySearchBar
        checkIn={stayCheckIn}
        checkOut={stayCheckOut}
        occupancy={stayOccupancy}
        hotelName={hotel.name}
        onApply={handleSearchApply}
      />

      <ScrollView>
        <View>
          <FlatList
            ref={galleryRef}
            data={images}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(item, i) => item?.id ?? `placeholder-${i}`}
            onMomentumScrollEnd={(e) => setActiveImage(Math.round(e.nativeEvent.contentOffset.x / width))}
            renderItem={({ item }) => (
              <Image
                source={resolveImageUrl(item?.url) ? { uri: resolveImageUrl(item.url) } : undefined}
                style={[styles.galleryImage, { width }]}
                contentFit="cover"
                placeholder={{ color: colors.surfaceMuted }}
              />
            )}
          />
          {images.length > 1 && (
            <View style={styles.galleryScrim} pointerEvents="none" />
          )}
          {images.length > 1 && (
            <View style={styles.dotsRow} pointerEvents="none">
              {images.map((_, i) => (
                <View key={i} style={[styles.dot, i === activeImage && styles.dotActive]} />
              ))}
            </View>
          )}
          {images.length > 1 && (
            <View style={styles.countChip} pointerEvents="none">
              <Ionicons name="images-outline" size={12} color={colors.white} />
              <Text style={styles.countChipText}>{activeImage + 1}/{images.length}</Text>
            </View>
          )}
          <View style={styles.galleryTopActions}>
            {isAuthenticated && (
              <Pressable
                onPress={() => toggle(hotel.id)}
                style={styles.galleryActionButton}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
              >
                <Ionicons name={wishlisted ? 'heart' : 'heart-outline'} size={20} color={wishlisted ? colors.danger600 : colors.textStrong} />
              </Pressable>
            )}
            <Pressable
              onPress={handleShare}
              style={styles.galleryActionButton}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Share hotel"
            >
              <Ionicons name="share-social-outline" size={20} color={colors.textStrong} />
            </Pressable>
          </View>
        </View>

        <FadeSlideIn style={styles.body}>
          <View style={styles.titleRow}>
            {hotel.starRating ? <StarRating count={hotel.starRating} /> : (
              <Text style={styles.propertyType}>{hotel.propertyTypeName ?? PROPERTY_TYPE_LABEL[hotel.propertyType] ?? hotel.propertyType?.replaceAll('_', ' ') ?? 'Stay'}</Text>
            )}
            {ratingValue != null && (
              <View style={styles.ratingRow}>
                <View style={styles.ratingChip}>
                  <Text style={styles.ratingChipText}>{ratingValue.toFixed(1)}</Text>
                </View>
                {ratingCount > 0 && <Text style={styles.caption}>{ratingCount.toLocaleString('en-IN')} reviews</Text>}
              </View>
            )}
          </View>
          <Text style={styles.name}>{hotel.name}</Text>
          <View style={styles.addressRow}>
            <Ionicons name="location-outline" size={14} color={colors.textMuted} />
            <Text style={styles.address}>{address}</Text>
          </View>

          {(hotel.petsAllowed || hotel.pets_allowed) && (
            <View style={{ marginTop: 6, alignSelf: 'flex-start' }}>
              <StatusBadge label="🐾 Pet friendly" tone="success" />
            </View>
          )}

          {(hotel.latitude || hotel.locationUrl) && (() => {
            const mapUrl = hotel.locationUrl ??
              `https://www.google.com/maps/search/?api=1&query=${hotel.latitude},${hotel.longitude}`;
            return (
              <Pressable
                style={styles.mapButton}
                onPress={async () => {
                  try {
                    const supported = await Linking.canOpenURL(mapUrl);
                    if (supported) await Linking.openURL(mapUrl);
                  } catch {
                    // Ignore unsupported map URL errors
                  }
                }}
                accessibilityRole="link"
                accessibilityLabel="View on map"
              >
                <Ionicons name="map-outline" size={14} color={colors.brand600} />
                <Text style={styles.mapButtonText}>View on map</Text>
                <Ionicons name="open-outline" size={12} color={colors.brand600} />
              </Pressable>
            );
          })()}

          {hotel.description ? (
            <Text style={styles.description}>{hotel.description}</Text>
          ) : (
            <Text style={styles.captionMuted}>The hotel has not added a description yet.</Text>
          )}

          {(hotel.checkInTime || hotel.checkOutTime) && (
            <View style={styles.timesRow}>
              {hotel.checkInTime && (
                <View style={styles.timeBlock}>
                  <Text style={styles.timeLabel}>Check-in</Text>
                  <Text style={styles.timeValue}>{formatTime12Hour(hotel.checkInTime)}</Text>
                </View>
              )}
              {hotel.checkOutTime && (
                <View style={styles.timeBlock}>
                  <Text style={styles.timeLabel}>Check-out</Text>
                  <Text style={styles.timeValue}>{formatTime12Hour(hotel.checkOutTime)}</Text>
                </View>
              )}
            </View>
          )}

          {hotel.amenities?.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Amenities</Text>
              <View style={styles.amenityGrid}>
                {hotel.amenities.map((a) => (
                  <View key={a.code} style={styles.amenityChip}>
                    <Ionicons name="checkmark-circle" size={14} color={colors.success600} />
                    <Text style={styles.amenityText}>{a.name}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {hotel.cancellationPolicies?.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Cancellation policy</Text>
              <View style={styles.policyCard}>
                <View style={styles.policyRow}>
                  <Ionicons name="shield-checkmark" size={16} color={colors.success600} style={{ marginTop: 1 }} />
                  <Text style={[styles.caption, { fontWeight: '700', color: colors.textStrong, flex: 1, fontSize: 13, lineHeight: 18 }]}>
                    {hotel.cancellationPolicies[0]?.summary}
                  </Text>
                </View>
                <View style={styles.policyNoteRow}>
                  <Ionicons name="information-circle-outline" size={13} color={colors.textMuted} style={{ marginTop: 1 }} />
                  <Text style={[styles.caption, { color: colors.textMuted, fontSize: 11, lineHeight: 15, flex: 1 }]}>
                    Some rooms and rates may have different cancellation terms. Check the room for details.
                  </Text>
                </View>
              </View>
            </View>
          )}

          {/* ── Guest Reviews — fetched live from /api/hotels/:slug/reviews ── */}
          <HotelReviewsSection
            hotelIdOrSlug={hotel.slug || String(hotel.id)}
            initialRating={hotel.rating}
          />

          {hotel.similarHotels?.length > 0 && (
            <View style={styles.similarSection}>
              <SectionHeader title="You might also like" />
              <FlatList
                data={hotel.similarHotels}
                horizontal
                showsHorizontalScrollIndicator={false}
                keyExtractor={(item) => String(item.id)}
                contentContainerStyle={{ gap: spacing.md }}
                renderItem={({ item }) => (
                  <View style={styles.similarCard}>
                    <HotelCard
                      hotel={item}
                      compact
                      variant="similar"
                      onPress={() => navigation.push('HotelDetails', { idOrSlug: item.slug, checkIn: stayCheckIn, checkOut: stayCheckOut, occupancy: stayOccupancy })}
                    />
                  </View>
                )}
              />
            </View>
          )}
        </FadeSlideIn>
      </ScrollView>

      <View style={styles.footer}>
        <AppButton
          title="See available rooms"
          icon={<Ionicons name="bed-outline" size={18} color={colors.white} />}
          onPress={goToRooms}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  galleryImage: { height: 280, backgroundColor: colors.surfaceMuted },
  // A flat scrim band (same visual language as HotelCard's illustrative-image strip) behind the dots and
  // count chip, so both stay legible over a bright photo without needing a gradient library.
  galleryScrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 56, backgroundColor: colors.scrimLight },
  dotsRow: { position: 'absolute', bottom: spacing.md, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.55)' },
  dotActive: { backgroundColor: colors.white, width: 8, height: 8, borderRadius: 4 },
  countChip: {
    position: 'absolute', top: spacing.md, right: spacing.md, flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.scrim, borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 4,
  },
  countChipText: { color: colors.white, fontSize: 11, fontWeight: '700' },
  // Floats over the gallery (top-left, mirroring HotelCard's own wishlist placement) instead of competing
  // with the hotel name for space in the title row below. 40dp visual size plus an 8dp hitSlop on the
  // Pressable gives a full 44dp+ effective touch target, the minimum comfortable size for a frequently-
  // tapped control.
  galleryTopActions: {
    position: 'absolute', top: spacing.md, left: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
  },
  galleryActionButton: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center',
  },
  body: { padding: spacing.lg, gap: spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  propertyType: { ...typography.tiny, color: colors.textMuted },
  name: { ...typography.display, color: colors.textStrong },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  address: { ...typography.caption, color: colors.textMuted, flexShrink: 1 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  ratingChip: { backgroundColor: colors.brand600, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  ratingChipText: { color: colors.white, fontSize: 12, fontWeight: '700' },
  caption: { ...typography.caption, color: colors.textMuted },
  captionMuted: { ...typography.caption, color: colors.textMuted, fontStyle: 'italic' },
  description: { ...typography.body, color: colors.textBody },
  timesRow: { flexDirection: 'row', gap: spacing.xl },
  timeBlock: { gap: 2 },
  timeLabel: { ...typography.tiny, color: colors.textMuted, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  timeValue: { ...typography.bodyStrong, color: colors.textStrong },
  section: { marginTop: spacing.md, gap: spacing.xs, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  sectionTitle: { ...typography.h2, color: colors.textStrong, marginBottom: spacing.xs },
  amenityGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  amenityChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 6,
  },
  amenityText: { ...typography.caption, color: colors.textBody },
  policyCard: {
    backgroundColor: colors.surfaceMuted,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: spacing.xs,
  },
  policyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  policyText: { flex: 1 },
  policyNoteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
    paddingLeft: 2,
  },
  mapButton: {
    flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start',
    backgroundColor: colors.brand50 ?? '#eff6ff', borderRadius: radius.pill,
    paddingHorizontal: spacing.md, paddingVertical: 6,
  },
  mapButtonText: { ...typography.captionStrong, color: colors.brand600 },
  similarSection: { marginTop: spacing.lg },
  similarCard: { width: 260 },
  // Deliberately NOT flexDirection: 'row' (it has exactly one child, the button, so a row never bought
  // anything). AppButton.js wraps its Pressable in an unstyled <Animated.View> for its press-scale
  // animation, which defaults to flexDirection: 'column' and has no size of its own. A `flex: 1` passed
  // in via AppButton's `style` prop lands on the Pressable, one level INSIDE that wrapper -- inside a row
  // footer, that `flex: 1` was being read relative to the column-direction Animated.View, not the row, so
  // it governed height (collapsing to ~23px, flex-basis: 0%) instead of width (collapsing to the label's
  // own ~185px), instead of filling the footer -- this was the actual bug (confirmed by inspecting the
  // real computed layout; a static reading of the styles alone did not explain it). With footer back to
  // its block-level default (column), AppButton's own Animated.View stretches to the footer's full width
  // the same, unforced way every other full-width AppButton in this app already relies on (e.g.
  // HomeScreen's "Search Hotels") -- no `style` override is needed here, or safe to add back as `flex: 1`.
  footer: { padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.borderSubtle, backgroundColor: colors.surfaceCard, ...shadow.floating },
});
