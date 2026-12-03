import { useRef, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button.jsx';
import { SafeImage } from '@/components/shared/SafeImage.jsx';
import { useAuth } from './AuthContext.jsx';

export function ProfileAvatarEditor() {
  const { user, uploadAvatar, removeAvatar } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      await uploadAvatar(file);
    } catch (err) {
      setError(err?.message || err?.response?.data?.message || 'Could not update profile picture.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    setError('');
    setBusy(true);
    try {
      await removeAvatar();
    } catch (err) {
      setError(err?.message || err?.response?.data?.message || 'Could not remove profile picture.');
    } finally {
      setBusy(false);
    }
  };

  const initials = `${(user?.firstName?.[0] ?? '').toUpperCase()}${(user?.lastName?.[0] ?? '').toUpperCase()}`;

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 p-5">
      <div className="flex items-center gap-4">
        {user?.avatarUrl ? (
          <SafeImage
            src={user.avatarUrl}
            alt={`${user?.firstName ?? 'User'} profile picture`}
            className="h-14 w-14 rounded-full border border-[var(--border-subtle)] object-cover"
          />
        ) : (
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-700 text-base font-semibold text-white">
            {initials}
          </div>
        )}
        <div>
          <p className="text-sm font-medium text-[var(--text-strong)]">Profile picture</p>
          <p className="text-xs text-[var(--text-muted)]">JPG, PNG, WebP or AVIF up to 8 MB.</p>
          {error && <p className="mt-1 text-xs text-danger-600">{error}</p>}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          className="hidden"
          onChange={handleFileChange}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
        >
          <Camera className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {busy ? 'Saving...' : user?.avatarUrl ? 'Change photo' : 'Upload photo'}
        </Button>
        {user?.avatarUrl && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={handleRemove}
            className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
          >
            <Trash2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Remove
          </Button>
        )}
      </div>
    </div>
  );
}
