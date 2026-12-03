import { pool } from '../db/pool.js';

export const signupOtpRepository = {
  async upsertPending(email, { codeHash, expiresAt }) {
    const { rows } = await pool.query(
      `INSERT INTO customer_signup_otps (email, code_hash, attempts, expires_at, verified_at, verification_token_hash, created_at)
       VALUES ($1, $2, 0, $3, NULL, NULL, now())
       ON CONFLICT (email)
       DO UPDATE SET
         code_hash = EXCLUDED.code_hash,
         attempts = 0,
         expires_at = EXCLUDED.expires_at,
         verified_at = NULL,
         verification_token_hash = NULL,
         created_at = now()
       RETURNING id, email::text AS email, expires_at`,
      [email, codeHash, expiresAt],
    );
    return rows[0];
  },

  async findByEmail(email, { client = pool, forUpdate = false } = {}) {
    const lockClause = forUpdate ? ' FOR UPDATE' : '';
    const { rows } = await client.query(
      `SELECT id, email::text AS email, code_hash, attempts, expires_at, verified_at, verification_token_hash
         FROM customer_signup_otps
        WHERE email = $1${lockClause}`,
      [email],
    );
    return rows[0] ?? null;
  },

  async incrementAttempts(id, client = pool) {
    await client.query(`UPDATE customer_signup_otps SET attempts = attempts + 1 WHERE id = $1`, [id]);
  },

  async markVerified(id, { verificationTokenHash, expiresAt }, client = pool) {
    await client.query(
      `UPDATE customer_signup_otps
          SET verified_at = now(),
              verification_token_hash = $2,
              expires_at = $3
        WHERE id = $1`,
      [id, verificationTokenHash, expiresAt],
    );
  },

  async consumeVerified(client, email, verificationTokenHash) {
    const { rowCount } = await client.query(
      `DELETE FROM customer_signup_otps
        WHERE email = $1
          AND verified_at IS NOT NULL
          AND verification_token_hash = $2
          AND expires_at > now()`,
      [email, verificationTokenHash],
    );
    return rowCount === 1;
  },
};
