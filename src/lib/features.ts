// Set ZL_MAIL_MODE=resend at build time only after enabling the provider on Pages.
// Development and CI sample builds use the local outbox and exercise the full account flow.
export const guestMode = process.env.ZL_ENV === 'production' && process.env.ZL_MAIL_MODE !== 'resend';
