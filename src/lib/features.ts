// Set ZL_MAIL_MODE=resend|emailit at build time only after enabling that provider on Pages (MAIL_MODE + API key).
// Development and CI sample builds use the local outbox and exercise the full account flow.
export const guestMode = process.env.ZL_ENV === 'production' && !['resend', 'emailit'].includes(process.env.ZL_MAIL_MODE ?? '');
