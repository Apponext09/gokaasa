import { couponService } from '../services/coupon.service.js';

/** Public, unauthenticated: the customer-facing offers list. See coupon.service.js#listPublic. */
export const offerController = {
  async list(req, res) {
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=60');
    return res.json({ items: await couponService.listPublic() });
  },
};
