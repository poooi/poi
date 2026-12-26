# Sentry Privacy and Data Scrubbing Configuration

This document describes poi's two-layer PII scrubbing strategy for Sentry project `poi` (`1250935`):

1. **Client-side scrubber** (`lib/sentry-scrubber.ts`, wired through `lib/sentry.ts` for both main and renderer processes):
   - Sets `sendDefaultPii: false` in `Sentry.init`.
   - Removes `event.user.ip_address` in `beforeSend`.
   - Scrubs both `frame.filename` and `frame.abs_path` by stripping configured base paths (`ROOT`, `APPDATA_PATH`) and redacting OS home-directory segments (`Users/<name>`, `home/<name>`).
   - Redacts `api_token` values, embedded HTTP/SOCKS proxy credentials (`scheme://user:pass@host:port`), `Bearer`/`Basic` tokens, and DMM login redirect URL query strings and `/=/path=...` segments across exception values, messages, tags, extra payloads, request fields, and breadcrumbs.
   - Drops `console` breadcrumbs and scrubs URLs, headers (`Authorization`, `Proxy-Authorization`, `Cookie`, `Set-Cookie`), and query strings on remaining breadcrumbs in `beforeBreadcrumb`.
2. **Server-side Sentry Relay rules** (`docs/sentry-relay-pii-config.json`):
   - Protects legacy poi desktop clients that do not yet include `lib/sentry-scrubber.ts`.
   - Strips transport IP addresses and redacts tokens, proxy credentials, DMM login redirect parameters, and OS usernames at ingestion before storage.

## Sentry Project `poi` (`1250935`) Settings

Apply the following settings to Sentry organization `poi`, project `poi` (ID `1250935`):

- `scrubIPAddresses`: `true`
- `dataScrubber`: `true`
- `dataScrubberDefaults`: `true`
- `sensitiveFields`:
  ```json
  [
    "api_token",
    "authorization",
    "proxy-authorization",
    "cookie",
    "set-cookie",
    "password",
    "passwd",
    "secret",
    "access_token",
    "refresh_token",
    "id_token",
    "api_key",
    "apikey",
    "x-api-key",
    "x-auth-token",
    "proxy.http.username",
    "proxy.http.password"
  ]
  ```
- `relayPiiConfig`: JSON string serialized from [`docs/sentry-relay-pii-config.json`](./sentry-relay-pii-config.json).

## Applying via Sentry API

A maintainer with a Sentry auth token carrying `project:write` scope can apply the versioned settings directly:

```bash
RELAY_PII_CONFIG=$(jq -c . docs/sentry-relay-pii-config.json)

curl -X PUT \
  "https://us.sentry.io/api/0/projects/poi/poi/" \
  -H "Authorization: Bearer ${SENTRY_AUTH_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "$(jq -n --arg relay "${RELAY_PII_CONFIG}" '{
    scrubIPAddresses: true,
    dataScrubber: true,
    dataScrubberDefaults: true,
    sensitiveFields: [
      "api_token",
      "authorization",
      "proxy-authorization",
      "cookie",
      "set-cookie",
      "password",
      "passwd",
      "secret",
      "access_token",
      "refresh_token",
      "id_token",
      "api_key",
      "apikey",
      "x-api-key",
      "x-auth-token",
      "proxy.http.username",
      "proxy.http.password"
    ],
    relayPiiConfig: $relay
  }')"
```

## Auditing Changes

When adding new sensitive fields or scrubbing patterns:

1. Update `lib/sentry-scrubber.ts` and its unit tests in `lib/__tests__/sentry-scrubber.spec.ts`.
2. Mirror the rule in `docs/sentry-relay-pii-config.json` (using Rust `regex`-compatible patterns without lookahead/lookbehind).
3. Re-apply the updated configuration to Sentry project `poi` (`1250935`).
