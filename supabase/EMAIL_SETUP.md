# Arcadium email setup

This repository contains the Arcadium-branded templates for every Supabase Auth email and an Edge Function for temporary/permanent account suspensions and bans.

## Hosted Supabase Auth emails

The hosted project currently has no custom SMTP configured, so Supabase says templates remain locked and it sends its default templates. To switch the sender and the message content:

1. Choose an email provider and verify a sender domain you control. Use an address on that verified domain; do not use `arcadium.com` unless you control and verify it with the provider.
2. In Supabase **Authentication → Emails → SMTP Settings**, configure that provider. Set the sender name to **Arcadium** and the sender address to the verified address.
3. In **Authentication → Emails → Templates**, apply the matching subject and content fields from [arcadium-email-templates.json](./arcadium-email-templates.json). The file covers confirmation, invitation, magic link, email change, password recovery, reauthentication and every configurable security notification (password/email/phone changes, linked/unlinked sign-in methods, and added/removed MFA methods).
4. Enable the security notifications in that page if you want those notices sent. Confirmation messages are sent only when email confirmation is enabled in the Auth provider settings.

Do not put SMTP passwords, provider keys or Supabase access tokens in this repository.

## Temporary and permanent suspension/ban emails

Supabase Auth templates do not cover moderation decisions. The `account-action-email` Edge Function sends the matching Arcadium email when a new `public.penalties` row is created for `suspend` or `ban`. A non-null `until` produces a temporary notice; a null `until` produces a permanent notice.

Before enabling the function:

1. Deploy `supabase/functions/account-action-email/index.ts`.
2. Add these Edge Function secrets in the Supabase dashboard:
   - `RESEND_API_KEY`: a Resend API key
   - `ARCADIUM_MAIL_FROM`: `Arcadium <address-on-your-verified-domain>`
   - `ARCADIUM_WEBHOOK_SECRET`: a long random secret used only by this webhook
   - `ARCADIUM_SITE_URL`: `https://renoasgarissogoatedmanlol546-crypto.github.io/arcadium-alpha/`
   - Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions; keep the service-role key server-side.
3. In Supabase **Database → Webhooks**, add an **INSERT** webhook on `public.penalties`, targeting the deployed `account-action-email` function. Add the request header `x-arcadium-webhook-secret` with the same value as `ARCADIUM_WEBHOOK_SECRET`.
4. Verify the sender domain with Resend before enabling the webhook.

The function ignores warnings and social restrictions. It sends only for new suspensions and bans, and uses the penalty ID as the provider idempotency key so webhook retries do not send duplicate messages.
