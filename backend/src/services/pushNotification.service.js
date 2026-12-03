import { pushTokenRepository } from '../repositories/pushToken.repository.js';
import { createLogger } from '../utils/logger.js';
import { buildPushMessages, extractInvalidTokens } from './pushPayload.js';

export { buildPushMessages, extractInvalidTokens };

const log = createLogger('push');
const EXPO_PUSH_ENDPOINT = 'https://exp.host/--/api/v2/push/send';

export const pushNotificationService = {
  async sendToUser(userId, { title, body, data = {} }) {
    try {
      const tokens = await pushTokenRepository.listActiveForUser(userId);
      if (!tokens.length) return { sent: 0 };

      const messages = buildPushMessages(tokens, { title, body, data });
      const response = await fetch(EXPO_PUSH_ENDPOINT, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-Encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(messages),
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        log.warn('expo push request failed', { status: response.status, userId });
        return { sent: 0 };
      }

      const payload = await response.json();
      const invalidTokens = extractInvalidTokens(messages, payload?.data);
      if (invalidTokens.length) {
        await pushTokenRepository.deactivateByTokens(invalidTokens);
      }

      return { sent: messages.length - invalidTokens.length };
    } catch (error) {
      log.warn('push delivery failed', { userId, message: error.message });
      return { sent: 0 };
    }
  },
};
