import { useEffect, useState, useCallback } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { ScreenContainer } from '../components/ScreenContainer.js';
import { LoadingView } from '../components/LoadingView.js';
import { ErrorView } from '../components/ErrorView.js';
import { EmptyState } from '../components/EmptyState.js';
import { OfferCard } from '../components/OfferCard.js';
import { FadeSlideIn } from '../components/FadeSlideIn.js';
import { offersApi } from '../api/offersApi.js';
import { colors } from '../theme/colors.js';
import { spacing, typography } from '../theme/spacing.js';

export default function OffersScreen({ navigation }) {
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const loadOffers = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const items = await offersApi.list();
      setOffers(items || []);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Could not load offers');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOffers();
  }, [loadOffers]);

  const handleApplyOffer = (offer) => {
    Alert.alert(
      offer.title,
      `Coupon code: ${offer.code}\n\n${offer.description || 'Apply this code at checkout to claim your discount.'}`,
      [
        { text: 'Close', style: 'cancel' },
        {
          text: 'Explore Hotels',
          onPress: () => {
            const destination = offer.destinations?.[0];
            navigation.navigate('Main', {
              screen: 'Search',
              params: destination ? { destination, label: destination } : undefined,
            });
          },
        },
      ],
    );
  };

  if (loading && !refreshing) {
    return <LoadingView label="Loading offers…" />;
  }

  if (error && offers.length === 0) {
    return <ErrorView message={error} onRetry={() => loadOffers()} />;
  }

  return (
    <ScreenContainer edges={['bottom']}>
      <FlatList
        data={offers}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadOffers(true)}
            tintColor={colors.brand600}
          />
        }
        ListHeaderComponent={
          offers.length > 0 ? (
            <Text style={styles.countHeader}>
              {offers.length} active offer{offers.length === 1 ? '' : 's'} available
            </Text>
          ) : null
        }
        ListEmptyComponent={
          <EmptyState
            icon="pricetag-outline"
            title="No active offers right now"
            description="Check back soon for new promotions and seasonal discounts."
          />
        }
        renderItem={({ item, index }) => (
          <FadeSlideIn delay={index * 30}>
            <OfferCard
              offer={item}
              onApply={handleApplyOffer}
              onPress={handleApplyOffer}
            />
          </FadeSlideIn>
        )}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  listContent: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  countHeader: {
    ...typography.tiny,
    color: colors.textMuted,
    marginBottom: spacing.xs,
    paddingHorizontal: 2,
  },
});
