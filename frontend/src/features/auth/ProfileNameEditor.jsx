import { useState } from 'react';
import { Pencil, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button.jsx';
import { Input, Label } from '@/components/ui/form-controls.jsx';
import { useAuth } from './AuthContext.jsx';
import { updateProfileSchema } from './schemas.js';

const GENDER_LABELS = {
  MALE: 'Male',
  FEMALE: 'Female',
  OTHER: 'Other',
  PREFER_NOT_TO_SAY: 'Prefer not to say',
};

/**
 * Self-service "edit your own profile" control, shared by the customer and staff Profile pages so there is
 * one editing codepath for every role.
 */
export function ProfileNameEditor() {
  const { user, updateProfile } = useAuth();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    dateOfBirth: '',
    gender: '',
    address: '',
    city: '',
    state: '',
    postalCode: '',
    country: '',
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const setField = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const startEdit = () => {
    setForm({
      firstName: user?.firstName ?? '',
      lastName: user?.lastName ?? '',
      phone: user?.phone ?? '',
      dateOfBirth: user?.dateOfBirth ? String(user.dateOfBirth).slice(0, 10) : '',
      gender: user?.gender ?? '',
      address: user?.address ?? '',
      city: user?.city ?? '',
      state: user?.state ?? '',
      postalCode: user?.postalCode ?? '',
      country: user?.country ?? '',
    });
    setErrors({});
    setEditing(true);
  };

  const cancel = () => {
    setEditing(false);
    setErrors({});
  };

  const save = async (event) => {
    event.preventDefault();
    const parsed = updateProfileSchema.safeParse(form);
    if (!parsed.success) {
      const fieldErrors = {};
      for (const issue of parsed.error.issues) fieldErrors[issue.path[0]] = issue.message;
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await updateProfile(parsed.data);
      toast.success('Your profile has been updated');
      setEditing(false);
    } catch (error) {
      toast.error(error.message || 'Could not update your profile');
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    const locationParts = [user?.address, user?.city, user?.state, user?.postalCode, user?.country].filter(Boolean);
    return (
      <div className="space-y-3 p-5">
        <div className="flex items-center gap-3">
          <UserRound className="h-5 w-5 text-brand-700" aria-hidden="true" />
          <div className="flex-1">
            <p className="text-xs text-[var(--text-muted)]">Name</p>
            <p className="text-sm font-medium text-[var(--text-strong)]">
              {user?.firstName} {user?.lastName}
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={startEdit}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit Profile
          </Button>
        </div>
        <div className="grid gap-2 pl-8 text-xs sm:grid-cols-2">
          <div>
            <span className="text-[var(--text-muted)]">Phone: </span>
            <span className="font-medium text-[var(--text-strong)]">{user?.phone || 'Not added'}</span>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">Date of birth: </span>
            <span className="font-medium text-[var(--text-strong)]">{user?.dateOfBirth ? String(user.dateOfBirth).slice(0, 10) : 'Not added'}</span>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">Gender: </span>
            <span className="font-medium text-[var(--text-strong)]">{user?.gender ? (GENDER_LABELS[user.gender] ?? user.gender) : 'Not added'}</span>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">Address: </span>
            <span className="font-medium text-[var(--text-strong)]">{locationParts.length ? locationParts.join(', ') : 'Not added'}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form className="space-y-4 p-5" onSubmit={save} noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="profile-first-name">First name</Label>
          <Input
            id="profile-first-name"
            value={form.firstName}
            onChange={setField('firstName')}
            invalid={Boolean(errors.firstName)}
            disabled={saving}
            autoComplete="given-name"
            maxLength={80}
          />
          {errors.firstName && <p className="text-xs text-danger-600">{errors.firstName}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-last-name">Last name</Label>
          <Input
            id="profile-last-name"
            value={form.lastName}
            onChange={setField('lastName')}
            invalid={Boolean(errors.lastName)}
            disabled={saving}
            autoComplete="family-name"
            maxLength={80}
          />
          {errors.lastName && <p className="text-xs text-danger-600">{errors.lastName}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-phone">Phone (optional)</Label>
          <Input
            id="profile-phone"
            value={form.phone}
            onChange={setField('phone')}
            invalid={Boolean(errors.phone)}
            disabled={saving}
            placeholder="+91 9876543210"
            maxLength={20}
          />
          {errors.phone && <p className="text-xs text-danger-600">{errors.phone}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-dob">Date of birth (optional)</Label>
          <Input
            id="profile-dob"
            type="date"
            value={form.dateOfBirth}
            onChange={setField('dateOfBirth')}
            invalid={Boolean(errors.dateOfBirth)}
            disabled={saving}
          />
          {errors.dateOfBirth && <p className="text-xs text-danger-600">{errors.dateOfBirth}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-gender">Gender (optional)</Label>
          <select
            id="profile-gender"
            value={form.gender}
            onChange={setField('gender')}
            disabled={saving}
            className="h-10 w-full rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-sm text-[var(--text-strong)] focus:border-brand-500 focus:outline-none"
          >
            <option value="">Select gender</option>
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
            <option value="OTHER">Other</option>
            <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-country">Country (optional)</Label>
          <Input
            id="profile-country"
            value={form.country}
            onChange={setField('country')}
            disabled={saving}
            placeholder="India"
            maxLength={100}
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="profile-address">Address (optional)</Label>
          <Input
            id="profile-address"
            value={form.address}
            onChange={setField('address')}
            disabled={saving}
            placeholder="House / Street / Area"
            maxLength={255}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-city">City (optional)</Label>
          <Input
            id="profile-city"
            value={form.city}
            onChange={setField('city')}
            disabled={saving}
            placeholder="Mumbai"
            maxLength={100}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-state">State (optional)</Label>
          <Input
            id="profile-state"
            value={form.state}
            onChange={setField('state')}
            disabled={saving}
            placeholder="Maharashtra"
            maxLength={100}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-postal-code">PIN / Postal code (optional)</Label>
          <Input
            id="profile-postal-code"
            value={form.postalCode}
            onChange={setField('postalCode')}
            disabled={saving}
            placeholder="400001"
            maxLength={20}
          />
        </div>
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={saving}>Save Changes</Button>
        <Button type="button" variant="ghost" size="sm" onClick={cancel} disabled={saving}>Cancel</Button>
      </div>
    </form>
  );
}
