/**
 * Contract tests for the thin API wrapper modules: each wrapper must call the right HTTP method/path
 * and unwrap the right field from the response body. These are pure mocked-contract tests -- they prove
 * the wrapper code is internally consistent with the shapes verified LIVE against production earlier in
 * this session (see the session's diagnostic notes), not fresh proof the backend itself behaves this way.
 */
jest.mock('../../src/api/client.js', () => ({
  api: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn(), patch: jest.fn() },
}));

import { api } from '../../src/api/client.js';
import { hotelsApi } from '../../src/api/hotelsApi.js';
import { bookingsApi } from '../../src/api/bookingsApi.js';
import { paymentsApi } from '../../src/api/paymentsApi.js';
import { wishlistApi } from '../../src/api/wishlistApi.js';
import { authApi } from '../../src/api/authApi.js';

beforeEach(() => jest.clearAllMocks());

describe('hotelsApi', () => {
  test('search() calls GET /hotels/search with the given params and returns the body as-is (items/total)', async () => {
    const body = { items: [{ id: 1 }], total: 1 };
    api.get.mockResolvedValue({ data: body });
    const result = await hotelsApi.search({ destination: 'mumbai', checkIn: '2026-11-12', checkOut: '2026-11-14' });
    expect(api.get).toHaveBeenCalledWith('/hotels/search', { params: { destination: 'mumbai', checkIn: '2026-11-12', checkOut: '2026-11-14' }, signal: undefined });
    expect(result).toBe(body);
  });

  test('search() forwards an AbortSignal so a screen can cancel a stale request', async () => {
    api.get.mockResolvedValue({ data: { items: [], total: 0 } });
    const controller = new AbortController();
    await hotelsApi.search({ destination: 'mumbai' }, { signal: controller.signal });
    expect(api.get).toHaveBeenCalledWith('/hotels/search', { params: { destination: 'mumbai' }, signal: controller.signal });
  });

  test('hotel() calls GET /hotels/:ref and unwraps response.data.hotel', async () => {
    const hotel = { id: 1, name: 'Abbot Hotel' };
    api.get.mockResolvedValue({ data: { hotel } });
    const result = await hotelsApi.hotel('abbot-hotel-navi-mumbai');
    expect(api.get).toHaveBeenCalledWith('/hotels/abbot-hotel-navi-mumbai');
    expect(result).toBe(hotel);
  });

  test('availability() calls GET /hotels/:ref/availability with params and returns the body as-is', async () => {
    const body = { roomTypes: [] };
    api.get.mockResolvedValue({ data: body });
    const result = await hotelsApi.availability('abbot-hotel-navi-mumbai', { checkIn: '2026-11-12', checkOut: '2026-11-14', occ: '2' });
    expect(api.get).toHaveBeenCalledWith('/hotels/abbot-hotel-navi-mumbai/availability', { params: { checkIn: '2026-11-12', checkOut: '2026-11-14', occ: '2' } });
    expect(result).toBe(body);
  });

  test('suggestDestinations() unwraps response.data.items', async () => {
    const items = [{ type: 'CITY', label: 'Mumbai' }];
    api.get.mockResolvedValue({ data: { items } });
    const result = await hotelsApi.suggestDestinations('Mumbai');
    expect(api.get).toHaveBeenCalledWith('/destinations/search', { params: { q: 'Mumbai' }, signal: undefined });
    expect(result).toBe(items);
  });

  test('amenities() unwraps response.data.amenities', async () => {
    const amenities = [{ code: 'WIFI', name: 'Free WiFi' }];
    api.get.mockResolvedValue({ data: { amenities } });
    const result = await hotelsApi.amenities();
    expect(api.get).toHaveBeenCalledWith('/amenities');
    expect(result).toBe(amenities);
  });
});

describe('bookingsApi', () => {
  test('createHold() posts to /booking/holds and unwraps response.data.hold', async () => {
    const hold = { id: 99, status: 'HELD' };
    api.post.mockResolvedValue({ data: { hold } });
    const input = { hotelId: 1, roomTypeId: 2, ratePlanId: 3, checkIn: '2026-11-12', checkOut: '2026-11-14', rooms: 1, occupancy: [{ adults: 2, childAges: [] }] };
    const result = await bookingsApi.createHold(input);
    expect(api.post).toHaveBeenCalledWith('/booking/holds', { ...input, sourcePlatform: 'MOBILE' });
    expect(result).toBe(hold);
  });

  test('applyCoupon() posts coupon code and unwraps response.data.hold', async () => {
    const hold = { id: 99, quote: { totals: { couponDiscount: 50000 } } };
    api.post.mockResolvedValue({ data: { hold } });
    const result = await bookingsApi.applyCoupon(99, 'SAVE10');
    expect(api.post).toHaveBeenCalledWith('/booking/holds/99/coupon', { code: 'SAVE10' });
    expect(result).toBe(hold);
  });

  test('removeCoupon() deletes coupon and unwraps response.data.hold', async () => {
    const hold = { id: 99, quote: { totals: { couponDiscount: 0 } } };
    api.delete.mockResolvedValue({ data: { hold } });
    const result = await bookingsApi.removeCoupon(99);
    expect(api.delete).toHaveBeenCalledWith('/booking/holds/99/coupon');
    expect(result).toBe(hold);
  });

  test('holdCoupons() gets coupons for hold and unwraps response.data.items', async () => {
    const items = [{ code: 'SAVE10', discountMinor: 50000 }];
    api.get.mockResolvedValue({ data: { items } });
    const result = await bookingsApi.holdCoupons(99);
    expect(api.get).toHaveBeenCalledWith('/booking/holds/99/coupons');
    expect(result).toBe(items);
  });

  test('hold() unwraps response.data.hold, including its quote', async () => {
    const hold = { id: 99, quote: { totals: { total: 500000 } } };
    api.get.mockResolvedValue({ data: { hold } });
    const result = await bookingsApi.hold(99);
    expect(api.get).toHaveBeenCalledWith('/booking/holds/99');
    expect(result).toBe(hold);
  });

  test('myTrips() calls GET /my-bookings with the tab param and returns the body as-is (items)', async () => {
    const body = { items: [{ id: 1, bookingRef: 'GK-1' }] };
    api.get.mockResolvedValue({ data: body });
    const result = await bookingsApi.myTrips('upcoming');
    expect(api.get).toHaveBeenCalledWith('/my-bookings', { params: { tab: 'upcoming' } });
    expect(result).toBe(body);
  });

  test('booking() unwraps response.data.booking (the full booking DTO)', async () => {
    const booking = { id: 1, bookingRef: 'GK-1', amounts: { total: 500000 } };
    api.get.mockResolvedValue({ data: { booking } });
    const result = await bookingsApi.booking(1);
    expect(api.get).toHaveBeenCalledWith('/bookings/1');
    expect(result).toBe(booking);
  });

  test('cancel() posts to /bookings/:id/cancel and unwraps response.data.booking', async () => {
    const booking = { id: 1, status: 'CANCELLED' };
    api.post.mockResolvedValue({ data: { booking } });
    const result = await bookingsApi.cancel(1);
    expect(api.post).toHaveBeenCalledWith('/bookings/1/cancel', {});
    expect(result).toBe(booking);
  });
});

describe('paymentsApi', () => {
  test('config() returns the body as-is (keyId/simulated/checkoutScriptUrl)', async () => {
    const body = { simulated: true, keyId: null, checkoutScriptUrl: null };
    api.get.mockResolvedValue({ data: body });
    const result = await paymentsApi.config();
    expect(api.get).toHaveBeenCalledWith('/payments/config');
    expect(result).toBe(body);
  });

  test('createOrder() posts { holdId } and returns the real order shape (orderId/amount/simulated)', async () => {
    const order = { orderId: 'order_1', amount: 500000, currency: 'INR', simulated: true, bookingId: 1 };
    api.post.mockResolvedValue({ data: order });
    const result = await paymentsApi.createOrder(99);
    expect(api.post).toHaveBeenCalledWith('/payments/create-order', { holdId: 99 });
    expect(result).toBe(order);
  });

  test('verify() posts the razorpay payload and returns { status, booking }', async () => {
    const body = { status: 'CONFIRMED', booking: { id: 1 } };
    api.post.mockResolvedValue({ data: body });
    const payload = { razorpay_order_id: 'o', razorpay_payment_id: 'p', razorpay_signature: 's' };
    const result = await paymentsApi.verify(payload);
    expect(api.post).toHaveBeenCalledWith('/payments/verify', payload);
    expect(result).toBe(body);
  });

  test('devCheckout() posts { razorpayOrderId, outcome } and returns the razorpay-shaped mock fields', async () => {
    const body = { razorpay_order_id: 'o', razorpay_payment_id: 'p', razorpay_signature: 's' };
    api.post.mockResolvedValue({ data: body });
    const result = await paymentsApi.devCheckout('o', 'success');
    expect(api.post).toHaveBeenCalledWith('/payments/dev/checkout', { razorpayOrderId: 'o', outcome: 'success' });
    expect(result).toBe(body);
  });
});

describe('wishlistApi', () => {
  test('list() unwraps response.data.items', async () => {
    const items = [{ id: 1, name: 'Abbot Hotel' }];
    api.get.mockResolvedValue({ data: { items } });
    const result = await wishlistApi.list();
    expect(api.get).toHaveBeenCalledWith('/wishlist');
    expect(result).toBe(items);
  });

  test('add() posts { hotelId } to /wishlist', async () => {
    api.post.mockResolvedValue({ data: { ok: true } });
    await wishlistApi.add(42);
    expect(api.post).toHaveBeenCalledWith('/wishlist', { hotelId: 42 });
  });

  test('remove() deletes /wishlist/:hotelId', async () => {
    api.delete.mockResolvedValue({ data: {} });
    await wishlistApi.remove(42);
    expect(api.delete).toHaveBeenCalledWith('/wishlist/42');
  });
});

describe('authApi profile and email change additions', () => {
  test('updateProfile() patches /auth/me and unwraps response.data.user', async () => {
    const updatedUser = { id: 1, firstName: 'Samarth', lastName: 'Giram', phone: '+91 9876543210' };
    api.patch.mockResolvedValue({ data: { user: updatedUser } });
    const payload = { firstName: 'Samarth', lastName: 'Giram', phone: '+91 9876543210' };
    const res = await authApi.updateProfile(payload);
    expect(api.patch).toHaveBeenCalledWith('/auth/me', payload);
    expect(res).toBe(updatedUser);
  });

  test('changePassword() posts /auth/change-password and returns data', async () => {
    const resData = { message: 'Password updated successfully' };
    api.post.mockResolvedValue({ data: resData });
    const payload = { currentPassword: 'OldPassword123!', newPassword: 'NewPassword123!' };
    const res = await authApi.changePassword(payload);
    expect(api.post).toHaveBeenCalledWith('/auth/change-password', payload);
    expect(res).toBe(resData);
  });

  test('pendingEmailChange() gets /auth/email-change and unwraps response.data.pending', async () => {
    const pending = { newEmail: 'new@example.com', requestedAt: '2026-11-23T10:00:00Z' };
    api.get.mockResolvedValue({ data: { pending } });
    const res = await authApi.pendingEmailChange();
    expect(api.get).toHaveBeenCalledWith('/auth/email-change');
    expect(res).toBe(pending);
  });

  test('requestEmailChange() posts /auth/email-change/request and returns data', async () => {
    const resData = { message: 'Code sent' };
    api.post.mockResolvedValue({ data: resData });
    const payload = { newEmail: 'new@example.com', currentPassword: 'Password123!' };
    const res = await authApi.requestEmailChange(payload);
    expect(api.post).toHaveBeenCalledWith('/auth/email-change/request', payload);
    expect(res).toBe(resData);
  });

  test('resendEmailChange() posts /auth/email-change/resend and returns data', async () => {
    const resData = { message: 'Code resent' };
    api.post.mockResolvedValue({ data: resData });
    const res = await authApi.resendEmailChange();
    expect(api.post).toHaveBeenCalledWith('/auth/email-change/resend');
    expect(res).toBe(resData);
  });

  test('verifyEmailChange() posts /auth/email-change/verify and returns data', async () => {
    const resData = { message: 'Email updated successfully' };
    api.post.mockResolvedValue({ data: resData });
    const payload = { code: '123456' };
    const res = await authApi.verifyEmailChange(payload);
    expect(api.post).toHaveBeenCalledWith('/auth/email-change/verify', payload);
    expect(res).toBe(resData);
  });

  test('cancelEmailChange() deletes /auth/email-change', async () => {
    api.delete.mockResolvedValue({ data: { ok: true } });
    await authApi.cancelEmailChange();
    expect(api.delete).toHaveBeenCalledWith('/auth/email-change');
  });

  test('googleLogin() posts /auth/google and returns data', async () => {
    const resData = { accessToken: 'tok-google', user: { id: 10, email: 'googleuser@example.com' } };
    api.post.mockResolvedValue({ data: resData });
    const payload = { credential: 'google-id-token' };
    const res = await authApi.googleLogin(payload);
    expect(api.post).toHaveBeenCalledWith('/auth/google', payload);
    expect(res).toBe(resData);
  });

  test('uploadAvatar() posts multipart formData to /auth/me/avatar and unwraps response.data.user', async () => {
    const updatedUser = { id: 1, avatarUrl: '/media/avatars/1/abc.jpg' };
    api.post.mockResolvedValue({ data: { user: updatedUser } });
    const formData = new FormData();
    const res = await authApi.uploadAvatar(formData);
    expect(api.post).toHaveBeenCalledWith('/auth/me/avatar', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    expect(res).toBe(updatedUser);
  });

  test('removeAvatar() deletes /auth/me/avatar and unwraps response.data.user', async () => {
    const updatedUser = { id: 1, avatarUrl: null };
    api.delete.mockResolvedValue({ data: { user: updatedUser } });
    const res = await authApi.removeAvatar();
    expect(api.delete).toHaveBeenCalledWith('/auth/me/avatar');
    expect(res).toBe(updatedUser);
  });

  test('sendSignupOtp() posts /auth/register/send-otp and returns data', async () => {
    const resData = { sent: true, message: 'Verification code sent' };
    api.post.mockResolvedValue({ data: resData });
    const res = await authApi.sendSignupOtp({ email: 'asha@example.com' });
    expect(api.post).toHaveBeenCalledWith('/auth/register/send-otp', { email: 'asha@example.com' });
    expect(res).toBe(resData);
  });

  test('verifySignupOtp() posts /auth/register/verify-otp and returns verification token', async () => {
    const resData = { verified: true, emailVerificationToken: 'tok-123' };
    api.post.mockResolvedValue({ data: resData });
    const res = await authApi.verifySignupOtp({ email: 'asha@example.com', code: '123456' });
    expect(api.post).toHaveBeenCalledWith('/auth/register/verify-otp', { email: 'asha@example.com', code: '123456' });
    expect(res).toBe(resData);
  });

  test('deleteAccount() posts /auth/me/delete and returns data', async () => {
    const resData = { deleted: true };
    api.post.mockResolvedValue({ data: resData });
    const res = await authApi.deleteAccount({ confirmation: 'DELETE', password: 'Password123!' });
    expect(api.post).toHaveBeenCalledWith('/auth/me/delete', { confirmation: 'DELETE', password: 'Password123!' });
    expect(res).toBe(resData);
  });
});
