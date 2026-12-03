import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import ProfileScreen from '../../src/screens/ProfileScreen.js';

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

const mockUploadAvatar = jest.fn();
const mockRemoveAvatar = jest.fn();
const mockDeleteAccount = jest.fn();
const mockLogout = jest.fn();
let mockUser = {
  id: 1,
  firstName: 'Samarth',
  lastName: 'Giram',
  email: 'samarth@example.com',
  avatarUrl: null,
};

jest.mock('../../src/context/AuthContext.js', () => ({
  useAuth: () => ({
    user: mockUser,
    isAuthenticated: true,
    logout: mockLogout,
    uploadAvatar: mockUploadAvatar,
    removeAvatar: mockRemoveAvatar,
    deleteAccount: mockDeleteAccount,
  }),
}));

describe('ProfileScreen', () => {
  const navigation = { navigate: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    mockUser = {
      id: 1,
      firstName: 'Samarth',
      lastName: 'Giram',
      email: 'samarth@example.com',
      avatarUrl: null,
    };
  });

  afterEach(() => {
    Alert.alert.mockRestore?.();
  });

  test('renders initials when avatarUrl is absent', async () => {
    const { getByText } = await render(<ProfileScreen navigation={navigation} />);
    expect(getByText('SG')).toBeTruthy();
  });

  test('picks a photo from library and calls uploadAvatar', async () => {
    ImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({ status: 'granted' });
    ImagePicker.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///tmp/photo.jpg', fileName: 'photo.jpg', mimeType: 'image/jpeg' }],
    });
    mockUploadAvatar.mockResolvedValue({ ...mockUser, avatarUrl: '/media/avatars/1/a.jpg' });

    jest.spyOn(Alert, 'alert').mockImplementation((title, msg, buttons) => {
      const libraryBtn = buttons?.find((b) => b.text === 'Choose from Library');
      libraryBtn?.onPress?.();
    });

    const { getByLabelText } = await render(<ProfileScreen navigation={navigation} />);
    fireEvent.press(getByLabelText('Change profile picture'));

    await waitFor(() => {
      expect(ImagePicker.requestMediaLibraryPermissionsAsync).toHaveBeenCalled();
      expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalled();
      expect(mockUploadAvatar).toHaveBeenCalledWith(expect.any(FormData));
    });
  });

  test('takes a photo with camera and calls uploadAvatar', async () => {
    ImagePicker.requestCameraPermissionsAsync.mockResolvedValue({ status: 'granted' });
    ImagePicker.launchCameraAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///tmp/cam.jpg', fileName: 'cam.jpg', mimeType: 'image/jpeg' }],
    });
    mockUploadAvatar.mockResolvedValue({ ...mockUser, avatarUrl: '/media/avatars/1/b.jpg' });

    jest.spyOn(Alert, 'alert').mockImplementation((title, msg, buttons) => {
      const cameraBtn = buttons?.find((b) => b.text === 'Take Photo');
      cameraBtn?.onPress?.();
    });

    const { getByLabelText } = await render(<ProfileScreen navigation={navigation} />);
    fireEvent.press(getByLabelText('Change profile picture'));

    await waitFor(() => {
      expect(ImagePicker.requestCameraPermissionsAsync).toHaveBeenCalled();
      expect(ImagePicker.launchCameraAsync).toHaveBeenCalled();
      expect(mockUploadAvatar).toHaveBeenCalledWith(expect.any(FormData));
    });
  });

  test('does not upload when photo permission is denied', async () => {
    ImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({ status: 'denied' });
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((title, msg, buttons) => {
      const libraryBtn = buttons?.find((b) => b.text === 'Choose from Library');
      libraryBtn?.onPress?.();
    });

    const { getByLabelText } = await render(<ProfileScreen navigation={navigation} />);
    fireEvent.press(getByLabelText('Change profile picture'));

    await waitFor(() => {
      expect(ImagePicker.requestMediaLibraryPermissionsAsync).toHaveBeenCalled();
      expect(alertSpy).toHaveBeenCalledWith(
        'Photo access needed',
        expect.stringContaining('Settings'),
      );
    });
    expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
    expect(mockUploadAvatar).not.toHaveBeenCalled();
  });

  test('removes existing avatar when Remove Photo is selected', async () => {
    mockUser = { ...mockUser, avatarUrl: '/media/avatars/1/existing.jpg' };
    mockRemoveAvatar.mockResolvedValue({ ...mockUser, avatarUrl: null });

    jest.spyOn(Alert, 'alert').mockImplementation((title, msg, buttons) => {
      const removeBtn = buttons?.find((b) => b.text === 'Remove Photo');
      removeBtn?.onPress?.();
    });

    const { getByLabelText, queryByText } = await render(<ProfileScreen navigation={navigation} />);
    expect(queryByText('SG')).toBeNull();
    fireEvent.press(getByLabelText('Change profile picture'));

    await waitFor(() => {
      expect(mockRemoveAvatar).toHaveBeenCalled();
    });
  });

  test('opens Delete account modal, validates DELETE, and calls deleteAccount', async () => {
    mockDeleteAccount.mockResolvedValue({ deleted: true });
    const utils = await render(<ProfileScreen navigation={navigation} />);

    await fireEvent.press(utils.getByText('Delete account'));
    expect(utils.getByText('Type DELETE to confirm')).toBeTruthy();

    await fireEvent.press(utils.getByText('Delete my account'));
    expect(utils.getByText('Type DELETE to confirm account deletion.')).toBeTruthy();
    expect(mockDeleteAccount).not.toHaveBeenCalled();

    await fireEvent.changeText(utils.getByPlaceholderText('DELETE'), 'DELETE');
    await fireEvent.changeText(utils.getByPlaceholderText('Current password'), 'Password123!');
    await fireEvent.press(utils.getByText('Delete my account'));

    await waitFor(() => {
      expect(mockDeleteAccount).toHaveBeenCalledWith({
        confirmation: 'DELETE',
        password: 'Password123!',
      });
    });
  });
});
