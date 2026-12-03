import { pool } from '../db/pool.js';

/**
 * INSERT ... SELECT succeeds with zero rows when a deployment is missing the requested role.
 * Throwing keeps the surrounding transaction from committing a valid-looking but roleless user.
 */
async function assignRole(client, userId, roleCode) {
  const roleAssignment = await client.query(
    `INSERT INTO user_roles (user_id, role_id)
     SELECT $1, id FROM roles WHERE code = $2
     RETURNING user_id`,
    [userId, roleCode],
  );
  if (roleAssignment.rowCount !== 1) {
    const error = new Error(`Staff role ${roleCode} is not available`);
    error.code = 'STAFF_ROLE_NOT_AVAILABLE';
    throw error;
  }
}

const USER_COLUMNS = `
  u.id, u.email::text AS email, u.password_hash, u.first_name, u.last_name,
  u.phone, u.avatar_storage_key, u.date_of_birth::text AS date_of_birth, u.gender,
  u.address, u.city, u.state, u.postal_code, u.country,
  u.is_active, u.email_verified_at, u.created_at, u.is_guest, u.hotel_review_access
`;

function toUser(row, roles, permissions) {
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.password_hash,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
    avatarStorageKey: row.avatar_storage_key ?? null,
    dateOfBirth: row.date_of_birth ?? null,
    gender: row.gender ?? null,
    address: row.address ?? null,
    city: row.city ?? null,
    state: row.state ?? null,
    postalCode: row.postal_code ?? null,
    country: row.country ?? null,
    isActive: row.is_active,
    emailVerifiedAt: row.email_verified_at,
    createdAt: row.created_at,
    isGuest: row.is_guest,
    hotelReviewAccess: row.hotel_review_access,
    roles,
    permissions,
  };
}

async function loadUserWithRoles(rows, client = pool) {
  if (rows.length === 0) return null;
  const [row] = rows;
  const { rows: roleRows } = await client.query(
    `SELECT r.code,
            COALESCE(array_agg(DISTINCT p.code ORDER BY p.code) FILTER (WHERE p.code IS NOT NULL), '{}') AS permissions
       FROM user_roles ur
       JOIN roles r ON r.id = ur.role_id
       LEFT JOIN role_permissions rp ON rp.role_id = r.id
       LEFT JOIN permissions p ON p.id = rp.permission_id
      WHERE ur.user_id = $1
      GROUP BY r.code
      ORDER BY r.code`,
    [row.id],
  );
  const roles = roleRows.map((role) => role.code);
  // A per-user override, kept separate from role_permissions: an onboarding executive individually
  // granted review access also gets the console.review / hotel.review permissions a HOTEL_REVIEW_EXECUTIVE
  // would otherwise need its own role for.
  const extraPermissions = row.hotel_review_access && roles.includes('HOTEL_ONBOARDING_EXECUTIVE')
    ? ['console.review', 'hotel.review']
    : [];
  return toUser(
    row,
    roles,
    [...new Set([...roleRows.flatMap((role) => role.permissions), ...extraPermissions])].sort(),
  );
}

export const userRepository = {
  async findByEmail(email, client = pool) {
    const { rows } = await client.query(
      `SELECT ${USER_COLUMNS} FROM users u WHERE u.email = $1 AND u.deleted_at IS NULL`,
      [email],
    );
    return loadUserWithRoles(rows, client);
  },

  async findById(id, client = pool) {
    const { rows } = await client.query(
      `SELECT ${USER_COLUMNS} FROM users u WHERE u.id = $1 AND u.deleted_at IS NULL`,
      [id],
    );
    return loadUserWithRoles(rows, client);
  },

  /** Inserts the user and grants a role, both inside the caller's transaction. */
  async create(client, { email, passwordHash, firstName, lastName, phone, roleCode, isGuest = false, hotelReviewAccess = false }) {
    const { rows } = await client.query(
      `INSERT INTO users (email, password_hash, first_name, last_name, phone, is_guest, hotel_review_access)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [email, passwordHash, firstName, lastName, phone ?? null, isGuest, hotelReviewAccess],
    );
    await assignRole(client, rows[0].id, roleCode);
    return rows[0].id;
  },

  /** Replaces a staff user's single role (admin Edit User flow). */
  async setRole(client, userId, roleCode) {
    await client.query(`DELETE FROM user_roles WHERE user_id = $1`, [userId]);
    await assignRole(client, userId, roleCode);
  },

  /** Admin Edit User flow: profile fields and the per-user review-access flag, independent of role. */
  async updateProfile(client, userId, { firstName, lastName, email, phone, hotelReviewAccess }) {
    await client.query(
      `UPDATE users
          SET first_name = $2, last_name = $3, email = $4, phone = $5, hotel_review_access = $6, updated_at = now()
        WHERE id = $1`,
      [userId, firstName, lastName, email, phone ?? null, hotelReviewAccess],
    );
  },

  // The only caller is the email-verified "reset password" flow, so setting a real password here always
  // means this is now a genuinely verified account -- clears is_guest so a later guest-checkout call
  // for this email can never again bypass the password that was just set.
  async updatePassword(client, userId, passwordHash) {
    await client.query(
      `UPDATE users SET password_hash = $2, is_guest = FALSE, updated_at = now() WHERE id = $1`,
      [userId, passwordHash],
    );
  },

  async updateEmail(client, userId, email) {
    await client.query(
      `UPDATE users
          SET email = $2, email_verified_at = now(), updated_at = now()
        WHERE id = $1`,
      [userId, email],
    );
  },

  /** Refreshes a guest's contact details for a new checkout, reusing their existing account rather than creating a duplicate. */
  async updateGuestContact(client, userId, { firstName, lastName, phone }) {
    await client.query(
      `UPDATE users SET first_name = $2, last_name = $3, phone = $4, updated_at = now() WHERE id = $1 AND is_guest`,
      [userId, firstName, lastName, phone ?? null],
    );
  },

  /** Self-service profile edit: updates name and any optional profile fields provided. */
  async updateName(client, userId, details) {
    const fieldMap = [
      ['firstName', 'first_name'],
      ['lastName', 'last_name'],
      ['phone', 'phone'],
      ['dateOfBirth', 'date_of_birth'],
      ['gender', 'gender'],
      ['address', 'address'],
      ['city', 'city'],
      ['state', 'state'],
      ['postalCode', 'postal_code'],
      ['country', 'country'],
    ];
    const sets = ['updated_at = now()'];
    const values = [userId];
    for (const [key, col] of fieldMap) {
      if (details[key] !== undefined) {
        values.push(details[key] || null);
        sets.push(`${col} = $${values.length}`);
      }
    }
    await client.query(`UPDATE users SET ${sets.join(', ')} WHERE id = $1`, values);
  },

  async touchLastLogin(userId) {
    await pool.query(`UPDATE users SET last_login_at = now() WHERE id = $1`, [userId]);
  },

  /** Partner self-service registration verifies the account's email via OTP before it can sign in with it. */
  async markEmailVerified(client, userId) {
    await client.query(`UPDATE users SET email_verified_at = now(), updated_at = now() WHERE id = $1`, [userId]);
  },

  async updateAvatar(client, userId, avatarStorageKey) {
    await client.query(`UPDATE users SET avatar_storage_key = $2, updated_at = now() WHERE id = $1`, [userId, avatarStorageKey ?? null]);
  },

  async hasActiveUpcomingBooking(client, userId) {
    const { rowCount } = await client.query(
      `SELECT 1 FROM bookings
        WHERE user_id = $1
          AND status IN ('CONFIRMED', 'REFUND_PENDING')
          AND check_out >= CURRENT_DATE
        LIMIT 1`,
      [userId],
    );
    return rowCount > 0;
  },

  async softDeleteAndAnonymize(client, userId, { anonymizedEmail, unusablePasswordHash }) {
    await client.query(
      `UPDATE users
          SET email = $2,
              password_hash = $3,
              first_name = 'Deleted',
              last_name = 'User',
              phone = NULL,
              avatar_storage_key = NULL,
              date_of_birth = NULL,
              gender = NULL,
              address = NULL,
              city = NULL,
              state = NULL,
              postal_code = NULL,
              country = NULL,
              is_active = FALSE,
              deleted_at = now(),
              updated_at = now()
        WHERE id = $1`,
      [userId, anonymizedEmail, unusablePasswordHash],
    );
    await client.query(
      `UPDATE user_push_tokens SET is_active = FALSE, updated_at = now() WHERE user_id = $1`,
      [userId],
    );
  },
};
