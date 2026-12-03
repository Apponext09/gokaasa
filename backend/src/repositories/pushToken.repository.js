import { pool } from '../db/pool.js';

export const pushTokenRepository = {
  async upsert(userId, { token, platform }) {
    await pool.query(
      `INSERT INTO user_push_tokens (user_id, expo_push_token, platform, is_active, updated_at)
       VALUES ($1, $2, $3, TRUE, now())
       ON CONFLICT (user_id, expo_push_token)
       DO UPDATE SET platform = EXCLUDED.platform, is_active = TRUE, updated_at = now()`,
      [userId, token, platform],
    );
  },

  async deactivate(userId, token) {
    await pool.query(
      `UPDATE user_push_tokens
          SET is_active = FALSE, updated_at = now()
        WHERE user_id = $1 AND expo_push_token = $2`,
      [userId, token],
    );
  },

  async deactivateByTokens(tokens) {
    if (!tokens.length) return;
    await pool.query(
      `UPDATE user_push_tokens
          SET is_active = FALSE, updated_at = now()
        WHERE expo_push_token = ANY($1::text[])`,
      [tokens],
    );
  },

  async listActiveForUser(userId) {
    const { rows } = await pool.query(
      `SELECT expo_push_token
         FROM user_push_tokens
        WHERE user_id = $1 AND is_active = TRUE`,
      [userId],
    );
    return rows.map((row) => row.expo_push_token);
  },
};
