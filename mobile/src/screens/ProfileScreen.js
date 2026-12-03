import { useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../components/ScreenContainer.js';
import { AppButton } from '../components/AppButton.js';
import { FadeSlideIn } from '../components/FadeSlideIn.js';
import { useAuth } from '../context/AuthContext.js';
import { resolveImageUrl } from '../utils/imageUrl.js';
import LoginScreen from './LoginScreen.js';
import { colors } from '../theme/colors.js';
import { radius, shadow, spacing, typography } from '../theme/spacing.js';

export default function ProfileScreen({ navigation }) {
  const { user, isAuthenticated, logout, uploadAvatar, removeAvatar, deleteAccount } = useAuth();
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  if (!isAuthenticated) {
    return <LoginScreen navigation={navigation} isTab />;
  }

  const avatarUri = resolveImageUrl(user.avatarUrl);

  async function handlePickImage(source) {
    const permission = source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (permission.status !== 'granted') {
      Alert.alert(
        source === 'camera' ? 'Camera access needed' : 'Photo access needed',
        source === 'camera'
          ? 'Please allow camera access in Settings to take a profile picture.'
          : 'Please allow photo library access in Settings to choose a profile picture.',
      );
      return;
    }

    const pickerOpts = {
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    };
    const result = source === 'camera'
      ? await ImagePicker.launchCameraAsync(pickerOpts)
      : await ImagePicker.launchImageLibraryAsync(pickerOpts);

    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];
    const formData = new FormData();
    formData.append('image', {
      uri: asset.uri,
      name: asset.fileName || 'avatar.jpg',
      type: asset.mimeType || 'image/jpeg',
    });

    setUploadingAvatar(true);
    try {
      await uploadAvatar(formData);
    } catch (err) {
      Alert.alert('Upload failed', err?.message || 'Could not update profile picture.');
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    setUploadingAvatar(true);
    try {
      await removeAvatar();
    } catch (err) {
      Alert.alert('Remove failed', err?.message || 'Could not remove profile picture.');
    } finally {
      setUploadingAvatar(false);
    }
  }

  function handleAvatarPress() {
    const options = [
      { text: 'Take Photo', onPress: () => handlePickImage('camera') },
      { text: 'Choose from Library', onPress: () => handlePickImage('library') },
    ];
    if (user.avatarUrl) {
      options.push({ text: 'Remove Photo', style: 'destructive', onPress: handleRemoveAvatar });
    }
    options.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('Profile Picture', 'Choose a photo option', options);
  }

  async function handleConfirmDelete() {
    if (deleteConfirm.trim() !== 'DELETE') {
      setDeleteError('Type DELETE to confirm account deletion.');
      return;
    }
    setDeleteError('');
    setDeleteBusy(true);
    try {
      await deleteAccount({
        confirmation: 'DELETE',
        password: deletePassword || undefined,
      });
      setDeleteOpen(false);
    } catch (err) {
      setDeleteError(err?.message || 'Could not delete your account.');
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <ScreenContainer>
      <ScrollView contentContainerStyle={styles.content}>
        <FadeSlideIn style={styles.avatarWrap}>
          <Pressable
            onPress={handleAvatarPress}
            disabled={uploadingAvatar}
            accessibilityRole="button"
            accessibilityLabel="Change profile picture"
            style={styles.avatarBtn}
          >
            <View style={styles.avatar}>
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={styles.avatarImage} contentFit="cover" />
              ) : (
                <Text style={styles.avatarInitials}>{(user.firstName?.[0] ?? '').toUpperCase()}{(user.lastName?.[0] ?? '').toUpperCase()}</Text>
              )}
              {uploadingAvatar && (
                <View style={styles.avatarOverlay}>
                  <ActivityIndicator color={colors.white} />
                </View>
              )}
            </View>
            <View style={styles.cameraBadge}>
              <Ionicons name="camera" size={14} color={colors.white} />
            </View>
          </Pressable>
          <Text style={styles.name}>{user.firstName} {user.lastName}</Text>
          <Text style={styles.email}>{user.email}</Text>
        </FadeSlideIn>

        <FadeSlideIn delay={80} style={[styles.menuCard, shadow.card]}>
          <MenuRow icon="create-outline" label="Edit profile" onPress={() => navigation.navigate('EditProfile')} />
          <MenuRow icon="notifications-outline" label="Notifications" onPress={() => navigation.navigate('Notifications')} />
          <MenuRow icon="briefcase-outline" label="My Trips" onPress={() => navigation.navigate('Main', { screen: 'MyTrips' })} />
          <MenuRow icon="heart-outline" label="Wishlist" onPress={() => navigation.navigate('Main', { screen: 'Wishlist' })} />
          <MenuRow icon="pricetag-outline" label="Offers for you" onPress={() => navigation.navigate('Offers')} last />
        </FadeSlideIn>

        <View style={styles.actionsWrap}>
          <AppButton
            title="Delete account"
            variant="secondary"
            icon={<Ionicons name="trash-outline" size={18} color={colors.danger600} />}
            onPress={() => {
              setDeleteConfirm('');
              setDeletePassword('');
              setDeleteError('');
              setDeleteOpen(true);
            }}
            style={styles.deleteBtn}
          />
          <AppButton title="Log out" variant="secondary" icon={<Ionicons name="log-out-outline" size={18} color={colors.textStrong} />} onPress={logout} style={styles.logout} />
        </View>
      </ScrollView>

      <Modal visible={deleteOpen} transparent animationType="fade" onRequestClose={() => !deleteBusy && setDeleteOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Delete account</Text>
            <Text style={styles.modalBody}>
              This permanently removes your personal details, photo, and login access. Past booking invoices remain anonymized for tax compliance.
            </Text>
            <Text style={styles.modalLabel}>Type DELETE to confirm</Text>
            <TextInput
              value={deleteConfirm}
              onChangeText={setDeleteConfirm}
              placeholder="DELETE"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="characters"
              style={styles.modalInput}
              editable={!deleteBusy}
            />
            <Text style={styles.modalLabel}>Password (if set)</Text>
            <TextInput
              value={deletePassword}
              onChangeText={setDeletePassword}
              placeholder="Current password"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              style={styles.modalInput}
              editable={!deleteBusy}
            />
            {deleteError ? <Text style={styles.modalError}>{deleteError}</Text> : null}
            <View style={styles.modalActions}>
              <AppButton
                title="Cancel"
                variant="secondary"
                disabled={deleteBusy}
                onPress={() => setDeleteOpen(false)}
                style={styles.modalBtn}
              />
              <AppButton
                title="Delete my account"
                variant="danger"
                loading={deleteBusy}
                onPress={handleConfirmDelete}
                style={styles.modalBtn}
              />
            </View>
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

function MenuRow({ icon, label, onPress, last }) {
  return (
    <Pressable style={({ pressed }) => [styles.menuRow, !last && styles.menuRowBorder, pressed && styles.menuRowPressed]} onPress={onPress}>
      <View style={styles.menuIconWrap}>
        <Ionicons name={icon} size={18} color={colors.brand600} />
      </View>
      <Text style={styles.menuLabel}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.lg },
  avatarWrap: { alignItems: 'center', gap: 4, marginTop: spacing.md },
  avatarBtn: { position: 'relative' },
  avatar: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.brand600, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: 76, height: 76 },
  avatarOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  cameraBadge: { position: 'absolute', bottom: 0, right: 0, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.brand700, borderWidth: 2, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  avatarInitials: { color: colors.white, fontSize: 26, fontWeight: '700' },
  name: { ...typography.h1, color: colors.textStrong, marginTop: spacing.sm },
  email: { ...typography.caption, color: colors.textMuted },
  menuCard: { backgroundColor: colors.surfaceCard, borderRadius: radius.card, overflow: 'hidden' },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  menuRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  menuRowPressed: { backgroundColor: colors.surfaceMuted },
  menuIconWrap: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.brand50, alignItems: 'center', justifyContent: 'center' },
  menuLabel: { ...typography.body, color: colors.textStrong, flex: 1 },
  actionsWrap: { gap: spacing.sm, marginTop: spacing.sm },
  deleteBtn: {},
  logout: {},
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(10, 23, 38, 0.55)', justifyContent: 'center', padding: spacing.lg },
  modalCard: { backgroundColor: colors.surfaceCard, borderRadius: radius.card, padding: spacing.lg, gap: spacing.sm },
  modalTitle: { ...typography.h2, color: colors.textStrong },
  modalBody: { ...typography.caption, color: colors.textBody, lineHeight: 18 },
  modalLabel: { ...typography.caption, color: colors.textStrong, fontWeight: '600', marginTop: spacing.xs },
  modalInput: {
    minHeight: 44, borderRadius: radius.control, borderWidth: 1, borderColor: colors.borderSubtle,
    backgroundColor: colors.surfacePage, paddingHorizontal: spacing.md, ...typography.body, color: colors.textStrong,
  },
  modalError: { ...typography.caption, color: colors.danger600 },
  modalActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  modalBtn: { flex: 1 },
});
