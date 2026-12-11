-- Hot-path partial and composite indexes for search, room availability, cancellations, and admin analytics.
CREATE INDEX IF NOT EXISTS hotels_published_city_rating_idx
  ON hotels (lower(city), guest_rating DESC NULLS LAST, review_count DESC)
  WHERE status = 'PUBLISHED' AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS room_types_hotel_active_idx
  ON room_types (hotel_id)
  WHERE status = 'ACTIVE' AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS inventory_reservations_booking_idx
  ON inventory_reservations (booking_id)
  WHERE booking_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS hotel_images_cover_lookup_idx
  ON hotel_images (hotel_id, is_cover DESC, sort_order ASC, id ASC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS bookings_created_at_idx
  ON bookings (created_at, status, hotel_id);

CREATE INDEX IF NOT EXISTS bookings_user_confirmed_idx
  ON bookings (user_id)
  WHERE status IN ('PAID', 'CONFIRMED');

CREATE INDEX IF NOT EXISTS payments_success_paid_at_idx
  ON payments (paid_at, booking_id)
  WHERE status = 'SUCCESS';

CREATE INDEX IF NOT EXISTS refunds_success_processed_at_idx
  ON refunds (processed_at, booking_id)
  WHERE status = 'SUCCESS';
