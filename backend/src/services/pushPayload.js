export function buildPushMessages(tokens, { title, body, data = {} }) {
  return tokens.map((to) => ({
    to,
    sound: 'default',
    title,
    body,
    data,
  }));
}

export function extractInvalidTokens(messages, tickets) {
  if (!Array.isArray(tickets)) return [];
  const invalid = [];
  for (let i = 0; i < tickets.length; i += 1) {
    const ticket = tickets[i];
    if (ticket?.status === 'error' && ticket?.details?.error === 'DeviceNotRegistered' && messages[i]?.to) {
      invalid.push(messages[i].to);
    }
  }
  return invalid;
}
