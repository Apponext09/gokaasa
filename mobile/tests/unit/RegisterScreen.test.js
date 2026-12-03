import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import RegisterScreen from '../../src/screens/RegisterScreen.js';
import { authApi } from '../../src/api/authApi.js';

jest.mock('../../src/api/authApi.js', () => ({
  authApi: {
    sendSignupOtp: jest.fn(),
    verifySignupOtp: jest.fn(),
  },
}));

const mockRegister = jest.fn();

jest.mock('../../src/context/AuthContext.js', () => ({
  useAuth: () => ({
    register: mockRegister,
  }),
}));

describe('RegisterScreen inline email OTP and confirm password', () => {
  const navigation = {
    navigate: jest.fn(),
    getParent: jest.fn(() => ({ goBack: jest.fn() })),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('verifies email with 6-digit OTP, checks confirm password, and submits registration', async () => {
    authApi.sendSignupOtp.mockResolvedValue({ sent: true, message: 'Code sent to asha@example.com.' });
    authApi.verifySignupOtp.mockResolvedValue({ verified: true, emailVerificationToken: 'tok_verified_abc123' });
    mockRegister.mockResolvedValue({ ok: true });

    const utils = await render(<RegisterScreen navigation={navigation} />);

    await fireEvent.changeText(utils.getByLabelText('First name'), 'Asha');
    await fireEvent.changeText(utils.getByLabelText('Last name'), 'Rao');
    await fireEvent.changeText(utils.getByLabelText('Email'), 'asha@example.com');
    await fireEvent.press(utils.getByText('Verify'));

    await waitFor(() => {
      expect(authApi.sendSignupOtp).toHaveBeenCalledWith({ email: 'asha@example.com' });
      expect(utils.getByLabelText('6-digit OTP')).toBeTruthy();
    });

    await fireEvent.changeText(utils.getByLabelText('6-digit OTP'), '123456');
    await fireEvent.press(utils.getByText('Verify OTP'));

    await waitFor(() => {
      expect(authApi.verifySignupOtp).toHaveBeenCalledWith({ email: 'asha@example.com', code: '123456' });
      expect(utils.getByText('Email verified')).toBeTruthy();
    });

    await fireEvent.changeText(utils.getByLabelText('Password'), 'Password123!');
    await fireEvent.changeText(utils.getByLabelText('Confirm password'), 'Mismatch123!');
    expect(utils.getByText('Passwords do not match')).toBeTruthy();

    await fireEvent.changeText(utils.getByLabelText('Confirm password'), 'Password123!');
    await fireEvent.press(utils.getByText('Create account'));

    await waitFor(() => {
      expect(mockRegister).toHaveBeenCalledWith({
        firstName: 'Asha',
        lastName: 'Rao',
        email: 'asha@example.com',
        phone: undefined,
        password: 'Password123!',
        emailVerificationToken: 'tok_verified_abc123',
      });
    });
  });
});
