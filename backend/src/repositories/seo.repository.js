import { pool } from '../db/pool.js';

/** Published hotels only; draft, unpublished, and deleted properties must never appear in sitemaps. */
export const seoRepository = {
  async listPublishedHotelsForSitemap() {
    const { rows } = await pool.query(
      `SELECT slug,
              city,
              GREATEST(updated_at, COALESCE(published_at, updated_at)) AS last_modified
         FROM hotels
        WHERE status = 'PUBLISHED'
          AND deleted_at IS NULL
        ORDER BY published_at DESC NULLS LAST, id ASC
        LIMIT 45000`,
    );
    return rows;
  },
};
