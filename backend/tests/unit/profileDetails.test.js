import { test } from 'node:test';
import assert from 'node:assert/strict';
import { updateProfileSchema } from '../../src/validators/auth.validator.js';

test('updateProfileSchema accepts optional DOB, gender, and address fields', () => {
  const parsed = updateProfileSchema.safeParse({
    firstName: 'Asha',
    lastName: 'Rao',
    phone: '+91 9876543210',
    dateOfBirth: '1995-05-12',
    gender: 'FEMALE',
    address: '12 Marine Drive',
    city: 'Mumbai',
    state: 'Maharashtra',
    postalCode: '400001',
    country: 'India',
  });

  assert.equal(parsed.success, true);
  assert.equal(parsed.data.dateOfBirth, '1995-05-12');
  assert.equal(parsed.data.gender, 'FEMALE');
  assert.equal(parsed.data.city, 'Mumbai');
});

test('updateProfileSchema normalizes blank optional strings to null and rejects bad DOB or gender', () => {
  const cleared = updateProfileSchema.safeParse({
    firstName: 'Asha',
    lastName: 'Rao',
    dateOfBirth: '',
    gender: '',
    address: '   ',
    city: '',
  });
  assert.equal(cleared.success, true);
  assert.equal(cleared.data.dateOfBirth, null);
  assert.equal(cleared.data.gender, null);
  assert.equal(cleared.data.address, null);
  assert.equal(cleared.data.city, null);

  const badDob = updateProfileSchema.safeParse({
    firstName: 'Asha',
    lastName: 'Rao',
    dateOfBirth: '12-05-1995',
  });
  assert.equal(badDob.success, false);

  const badGender = updateProfileSchema.safeParse({
    firstName: 'Asha',
    lastName: 'Rao',
    gender: 'UNKNOWN',
  });
  assert.equal(badGender.success, false);
});
