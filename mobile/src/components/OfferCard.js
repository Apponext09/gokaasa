import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { StatusBadge } from './StatusBadge.js';
import { resolveImageUrl } from '../utils/imageUrl.js';
import { colors } from '../theme/colors.js';
import { radius, shadow, spacing, typography, PRESSED_OPACITY } from '../theme/spacing.js';

/**
 * Compact list offer card (50% smaller height).
 * Layout:
 * [ Thumbnail 52x52 ] [ Top: Discount Badge + CODE ]  [ Apply Button ]
 *                     [ Middle: Offer Title        ]
 *                     [ Bottom: Valid till Date    ]
 */
export function OfferCard({ offer, onApply, onPress, style }) {
  const discountLabel =
    offer.discountType === 'PERCENT'
      ? `${offer.discountValue}% OFF`
      : `₹${offer.discountValue} OFF`;

  const validUntilText = offer.validUntil
    ? new Date(offer.validUntil).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
    : null;

  const imageUrl = resolveImageUrl(offer.imageUrl);

  const handleAction = () => {
    if (onApply) {
      onApply(offer);
    } else if (onPress) {
      onPress(offer);
    }
  };

  return (
    <Pressable
      style={({ pressed }) => [
        styles.card,
        shadow.subtle,
        style,
        pressed && { opacity: PRESSED_OPACITY },
      ]}
      onPress={onPress || handleAction}
      accessibilityRole="button"
      accessibilityLabel={`${offer.title}, coupon code ${offer.code}`}
    >
      <View style={styles.thumbWrap}>
        {imageUrl ? (
          <Image source={{ uri: imageUrl }} style={styles.thumb} contentFit="cover" />
        ) : (
          <View style={styles.thumbPlaceholder}>
            <Ionicons name="pricetag" size={20} color={colors.accent600} />
          </View>
        )}
      </View>

      <View style={styles.details}>
        <View style={styles.topRow}>
          <StatusBadge label={discountLabel} tone="premium" />
          <View style={styles.codeBadge}>
            <Text style={styles.codeText}>{offer.code}</Text>
          </View>
        </View>

        <Text style={styles.title} numberOfLines={1}>
          {offer.title}
        </Text>

        {validUntilText && (
          <Text style={styles.meta} numberOfLines={1}>
            Valid till {validUntilText}
          </Text>
        )}
      </View>

      <Pressable
        style={({ pressed }) => [
          styles.applyBtn,
          pressed && { opacity: PRESSED_OPACITY },
        ]}
        onPress={handleAction}
        accessibilityRole="button"
        accessibilityLabel={`Apply coupon ${offer.code}`}
      >
        <Text style={styles.applyBtnText}>Apply</Text>
      </Pressable>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.sm,
    gap: spacing.sm,
    minHeight: 64,
  },
  thumbWrap: {
    width: 52,
    height: 52,
    borderRadius: radius.control,
    overflow: 'hidden',
    backgroundColor: colors.brand50,
  },
  thumb: {
    width: '100%',
    height: '100%',
  },
  thumbPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.accent50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  details: {
    flex: 1,
    gap: 2,
    justifyContent: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  codeBadge: {
    borderWidth: 1,
    borderColor: colors.brand300,
    borderStyle: 'dashed',
    backgroundColor: colors.brand50,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.control,
  },
  codeText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.brand700,
    letterSpacing: 0.5,
  },
  title: {
    ...typography.captionStrong,
    color: colors.textStrong,
    fontSize: 13,
    lineHeight: 16,
  },
  meta: {
    ...typography.tiny,
    color: colors.textMuted,
    fontSize: 10,
    lineHeight: 13,
  },
  applyBtn: {
    backgroundColor: colors.brand600,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnText: {
    fontSize: 11,
    color: colors.white,
    fontWeight: '700',
  },
});
