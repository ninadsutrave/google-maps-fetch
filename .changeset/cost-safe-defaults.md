---
'google-maps-fetch': minor
---

Changes that make costs easier to see and control:

- **Retries are off by default** (`retries` was 2). A retry is a new request: after a timeout, Google may already have answered and billed the first attempt. Set `retries` to turn them back on.
- **`onRequest` and `onResponse`** run before and after every attempt, with the method, URL (without the key), field mask, billing tier, attempt number, status and duration. Throw in `onRequest` to stop a request, for example at your own daily cap.
- **`skuFor(method, fields)`** returns the billing tier of a Places field mask: Essentials IDs Only, Essentials, Pro, Enterprise or Enterprise + Atmosphere.
- **`searchText` and `searchNearby` take plain field names** (`['id', 'displayName']`) and add the `places.` prefix themselves.
- README: sessions on a server, where the browser holds the token, and examples for Supabase Edge Functions, Cloudflare Workers and Vercel Edge.
