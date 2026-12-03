import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../components/ScreenContainer.js';
import { AppInput } from '../components/AppInput.js';
import { AppButton } from '../components/AppButton.js';
import { FadeSlideIn } from '../components/FadeSlideIn.js';
import { useAuth } from '../context/AuthContext.js';
import { authApi } from '../api/authApi.js';
import { colors } from '../theme/colors.js';
import { radius, spacing, typography } from '../theme/spacing.js';

/** Server field paths look like "body.email" (backend/src/middleware/validate.js); this strips the
 * prefix so a field error lands on the right input, same convention as the website's applyServerFieldErrors. */
function fieldError(error, name) {
  return error?.fieldErrors?.[`body.${name}`] ?? error?.fieldErrors?.[name];
}

export default function RegisterScreen({ navigation }) {
  const { register } = useAuth();
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '', confirmPassword: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpError, setOtpError] = useState(null);
  const [otpInfo, setOtpInfo] = useState(null);
  const [emailVerificationToken, setEmailVerificationToken] = useState('');
  const [verifiedEmail, setVerifiedEmail] = useState('');

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  const normalizedEmail = form.email.trim().toLowerCase();
  const isEmailVerified = Boolean(emailVerificationToken) && verifiedEmail === normalizedEmail;
  const passwordMismatch = form.confirmPassword.length > 0 && form.password !== form.confirmPassword;

  const handleSendOtp = async () => {
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setOtpError('Enter a valid email address first.');
      return;
    }
    setOtpError(null);
    setOtpInfo(null);
    setOtpBusy(true);
    try {
      const res = await authApi.sendSignupOtp({ email: normalizedEmail });
      setOtpSent(true);
      setOtpCode('');
      setEmailVerificationToken('');
      setVerifiedEmail('');
      setOtpInfo(res?.message || `Verification code sent to ${normalizedEmail}.`);
    } catch (err) {
      setOtpError(err?.message || 'Could not send verification code.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setOtpError('Enter the 6-digit verification code.');
      return;
    }
    setOtpError(null);
    setOtpBusy(true);
    try {
      const res = await authApi.verifySignupOtp({ email: normalizedEmail, code: otpCode.trim() });
      setEmailVerificationToken(res.emailVerificationToken);
      setVerifiedEmail(normalizedEmail);
      setOtpInfo(null);
    } catch (err) {
      setOtpError(err?.message || 'Invalid verification code.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleResetEmail = () => {
    setEmailVerificationToken('');
    setVerifiedEmail('');
    setOtpSent(false);
    setOtpCode('');
    setOtpError(null);
    setOtpInfo(null);
  };

  const onSubmit = async () => {
    if (!isEmailVerified) {
      setError({ message: 'Please verify your email address with the 6-digit OTP first.' });
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError({ message: 'Passwords do not match.' });
      return;
    }
    setError(null);
    setBusy(true);
    const result = await register({
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: normalizedEmail,
      phone: form.phone.trim() || undefined,
      password: form.password,
      emailVerificationToken,
    });
    setBusy(false);
    if (result.ok) {
      navigation.getParent()?.goBack();
    } else {
      setError(result.error);
    }
  };

  const canSubmit =
    form.firstName.trim() &&
    form.lastName.trim() &&
    isEmailVerified &&
    form.password.length >= 10 &&
    /[A-Za-z]/.test(form.password) &&
    /\d/.test(form.password) &&
    form.password === form.confirmPassword;

  return (
    <ScreenContainer edges={['bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <FadeSlideIn style={styles.brandMark}>
            <Ionicons name="bed" size={26} color={colors.white} />
          </FadeSlideIn>
          <Text style={styles.title}>Create your account</Text>
          <Text style={styles.subtitle}>Book faster, track trips, and save hotels you love.</Text>

          <AppInput label="First name" accessibilityLabel="First name" value={form.firstName} onChangeText={set('firstName')} error={fieldError(error, 'firstName')} />
          <AppInput label="Last name" accessibilityLabel="Last name" value={form.lastName} onChangeText={set('lastName')} error={fieldError(error, 'lastName')} />
          <View style={styles.emailRow}>
            <AppInput
              label="Email"
              accessibilityLabel="Email"
              value={form.email}
              onChangeText={set('email')}
              editable={!isEmailVerified}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              error={fieldError(error, 'email')}
              containerStyle={styles.flex}
            />
            {isEmailVerified ? (
              <AppButton title="Change" variant="ghost" size="sm" onPress={handleResetEmail} style={styles.inlineBtn} />
            ) : (
              <AppButton
                title={otpSent ? 'Resend' : 'Verify'}
                variant="outline"
                size="sm"
                loading={otpBusy}
                onPress={handleSendOtp}
                style={styles.inlineBtn}
              />
            )}
          </View>

          {isEmailVerified ? (
            <View style={styles.verifiedBadge}>
              <Ionicons name="checkmark-circle" size={16} color={colors.success600} />
              <Text style={styles.verifiedText}>Email verified</Text>
            </View>
          ) : otpSent ? (
            <View style={styles.otpCard}>
              {otpInfo ? <Text style={styles.hint}>{otpInfo}</Text> : null}
              <View style={styles.emailRow}>
                <AppInput
                  label="6-digit OTP"
                  accessibilityLabel="6-digit OTP"
                  value={otpCode}
                  onChangeText={(v) => setOtpCode(v.replace(/\D/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="123456"
                  containerStyle={styles.flex}
                />
                <AppButton
                  title="Verify OTP"
                  size="sm"
                  loading={otpBusy}
                  disabled={otpCode.length !== 6}
                  onPress={handleVerifyOtp}
                  style={styles.inlineBtn}
                />
              </View>
              {otpError ? <Text style={styles.error}>{otpError}</Text> : null}
            </View>
          ) : otpError ? (
            <Text style={styles.error}>{otpError}</Text>
          ) : null}

          <AppInput label="Phone (optional)" accessibilityLabel="Phone (optional)" value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" error={fieldError(error, 'phone')} />
          <AppInput
            label="Password"
            accessibilityLabel="Password"
            value={form.password}
            onChangeText={set('password')}
            editable={isEmailVerified}
            secureTextEntry
            error={fieldError(error, 'password')}
          />
          <AppInput
            label="Confirm password"
            accessibilityLabel="Confirm password"
            value={form.confirmPassword}
            onChangeText={set('confirmPassword')}
            editable={isEmailVerified}
            secureTextEntry
            error={passwordMismatch ? 'Passwords do not match' : null}
          />
          <Text style={styles.hint}>At least 10 characters, with a letter and a number.</Text>
          {error?.message ? <Text style={styles.error}>{error.message}</Text> : null}

          <AppButton title="Create account" onPress={onSubmit} loading={busy} disabled={!canSubmit} style={styles.submit} />
          <AppButton title="Already have an account? Sign in" variant="ghost" size="sm" onPress={() => navigation.navigate('Login')} />
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.xxl, gap: spacing.md },
  brandMark: {
    width: 56, height: 56, borderRadius: radius.card, backgroundColor: colors.brand600,
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm, alignSelf: 'center',
  },
  title: { ...typography.display, color: colors.textStrong, textAlign: 'center' },
  subtitle: { ...typography.body, color: colors.textMuted, marginBottom: spacing.md, textAlign: 'center' },
  emailRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  inlineBtn: { marginBottom: 2 },
  otpCard: {
    padding: spacing.md,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.surfaceMuted,
    gap: spacing.xs,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.control,
    backgroundColor: colors.success50,
  },
  verifiedText: { ...typography.captionStrong, color: colors.success600 },
  hint: { ...typography.tiny, color: colors.textMuted, marginTop: -spacing.sm },
  error: { ...typography.caption, color: colors.danger600 },
  submit: { marginTop: spacing.sm },
});
