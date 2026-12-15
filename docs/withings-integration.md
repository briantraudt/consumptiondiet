# Optional Withings Wi-Fi scale integration

The user sets up their scale in the Withings app. Consumption Diet has a private dashboard at /scale (not the shareable results URL). Participant texts a browser-specific, expiring code from their enrolled phone, separately consents, then authorizes through Withings OAuth. Device and other entries are labeled, never interpreted as proof of identity. No BMI, body composition, historical measurements, targets, refunds, rewards, coach input or admin/partner access. The participant can disconnect and delete local readings. STOP disconnects when enabled; DELETE cascades. Credentials are encrypted at rest using AES-256-GCM and a distinct key. Only a service role can access the private session and connection tables.

## Configuration (production only)
1. Register a Public API developer application at https://developer.withings.com/ and set its callback URL to https://www.consumptiondiet.com/api/withings/callback.
2. Add WITHINGS_CLIENT_ID and WITHINGS_CLIENT_SECRET to Vercel production as sensitive variables. Generate a **separate** random 32-byte key, base64 encoded, for WITHINGS_TOKEN_KEY. Never copy production secrets to preview or logs; do not rotate this key without disconnecting or migrating encrypted connections.
3. Apply the reviewed schema migration with private RLS and grants. Confirm SMS signed inbound, enrolled adult test user, TWILIO_FROM_NUMBER, Twilio credentials, consent and STOP. The default disabled page does not use database or provider credentials.
4. Enable WITHINGS_ENABLED=true only for the consenting test cohort. Redeploy. Test /scale with a real Withings account and a real Wi-Fi scale: verify from enrolled phone, authorize, sync manually, verify webhook receives HEAD and POST, token refresh, duplicate notification handling, permission revocation, timeout, disconnect, STOP, DELETE. Confirm no measurements in logs, AI, public links or admin. Verify provider's terms, API limits and privacy/care review before broader launch.
5. The webhook uses a per-connection HMAC URL and never trusts measurements in the notification. It fetches the last 30-day interval (starting at connection) and replaces the private readings atomically. Manual Sync now catches missed notifications and retries subscription failures. Add a secured daily reconciliation/retention worker before scale. If syncing stops, readings over 30 days are hidden; disconnect deletes the entire local record. Revoking in Withings removes provider authorization; disconnect attempts notification removal with a valid access token.
6. The integration uses the official Withings Public API and requires a registered developer application and user authorization. Do not claim production sync is verified until actual provider test passes.

References:
- https://developer.withings.com/developer-guide/v3/integration-guide/public-health-data-api/get-access/oauth-web-flow/
- https://developer.withings.com/developer-guide/v3/integration-guide/public-health-data-api/data-api/notifications/notification-subscribe/
- https://developer.withings.com/api-reference/
