import React from 'react';
import { render, screen, waitFor } from '@testing-library/react-native';
import OffersScreen from '../../src/screens/OffersScreen.js';
import { offersApi } from '../../src/api/offersApi.js';

jest.mock('../../src/api/offersApi.js', () => ({
  offersApi: {
    list: jest.fn(),
  },
}));

describe('OffersScreen', () => {
  const navigation = {
    navigate: jest.fn(),
    goBack: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('renders list of offers with title, code, and apply button', async () => {
    offersApi.list.mockResolvedValueOnce([
      {
        id: 1,
        code: 'WELCOME10',
        title: '10% Welcome Discount',
        description: 'Enjoy 10% off on your first stay',
        discountType: 'PERCENT',
        discountValue: 10,
        validUntil: '2026-12-31T23:59:59.000Z',
        imageUrl: null,
      },
    ]);

    await render(<OffersScreen navigation={navigation} />);

    await waitFor(() => {
      expect(screen.getByText('1 active offer available')).toBeTruthy();
      expect(screen.getByText('10% Welcome Discount')).toBeTruthy();
      expect(screen.getByText('WELCOME10')).toBeTruthy();
      expect(screen.getByText('Apply')).toBeTruthy();
    });
  });

  test('renders empty state when no offers are available', async () => {
    offersApi.list.mockResolvedValueOnce([]);

    await render(<OffersScreen navigation={navigation} />);

    await waitFor(() => {
      expect(screen.getByText('No active offers right now')).toBeTruthy();
    });
  });
});
