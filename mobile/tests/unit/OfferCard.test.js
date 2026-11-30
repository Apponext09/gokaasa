import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { OfferCard } from '../../src/components/OfferCard.js';

describe('OfferCard Component', () => {
  const mockOffer = {
    id: 1,
    code: 'SAVE20',
    title: '20% Off Your Luxury Stay',
    description: 'Save big on selected resorts across Goa and Mumbai.',
    discountType: 'PERCENT',
    discountValue: 20,
    validUntil: '2026-12-31T23:59:59.000Z',
    imageUrl: 'https://images.unsplash.com/photo-1566073771259-6a8506099945',
  };

  test('renders offer title, code, and discount badge', async () => {
    await render(<OfferCard offer={mockOffer} />);

    expect(screen.getByText('20% Off Your Luxury Stay')).toBeTruthy();
    expect(screen.getByText('SAVE20')).toBeTruthy();
    expect(screen.getByText('20% OFF')).toBeTruthy();
    expect(screen.getByText('Apply')).toBeTruthy();
  });

  test('calls onApply callback when Apply button is tapped', async () => {
    const onApplyMock = jest.fn();
    await render(<OfferCard offer={mockOffer} onApply={onApplyMock} />);

    const button = screen.getByLabelText('Apply coupon SAVE20');
    fireEvent.press(button);
    expect(onApplyMock).toHaveBeenCalledTimes(1);
  });

  test('handles flat rupee discount format', async () => {
    const flatOffer = {
      ...mockOffer,
      discountType: 'FIXED',
      discountValue: 500,
      imageUrl: null,
    };
    await render(<OfferCard offer={flatOffer} />);

    expect(screen.getByText('₹500 OFF')).toBeTruthy();
  });
});
