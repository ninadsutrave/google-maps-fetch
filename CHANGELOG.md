# google-maps-fetch

## 0.2.1

### Patch Changes

- a85e68c: Also published on JSR as `@ninadsutrave/google-maps-fetch` (`deno add jsr:@ninadsutrave/google-maps-fetch`). Public functions now have explicit return types, which JSR needs for fast type checking; the types themselves are unchanged.

## 0.2.0

### Minor Changes

- 62f4d8c: Changes that make costs easier to see and control:

  - **Retries are off by default** (`retries` was 2). A retry is a new request: after a timeout, Google may already have answered and billed the first attempt. Set `retries` to turn them back on.
  - **`onRequest` and `onResponse`** run before and after every attempt, with the method, URL (without the key), field mask, billing tier, attempt number, status and duration. Throw in `onRequest` to stop a request, for example at your own daily cap.
  - **`skuFor(method, fields)`** returns the billing tier of a Places field mask: Essentials IDs Only, Essentials, Pro, Enterprise or Enterprise + Atmosphere.
  - **`searchText` and `searchNearby` take plain field names** (`['id', 'displayName']`) and add the `places.` prefix themselves.
  - README: sessions on a server, where the browser holds the token, and examples for Supabase Edge Functions, Cloudflare Workers and Vercel Edge.

## 0.1.9

### Patch Changes

- a73f7de: Add npm keywords so the package shows up in more searches.

## 0.1.8

### Patch Changes

- 86cef29: `/compat` reads `departure_time` and `arrival_time` given as strings, as the legacy client passed them through: seconds since the epoch (`"1893488400"`) or an ISO date. A numeric string used to throw `Invalid time value`; an unreadable time now throws an error that names the value.

## 0.1.7

### Patch Changes

- 39a1679: `/compat` accepts list params the way the legacy client did, as an array or a `|`-separated string: `types` in `placeAutocomplete` (an array used to throw `types.split is not a function`), `type` in `placesNearby` and `textSearch` (only the first is used, as before), and `avoid` and `transit_mode` in `directions` and `distancematrix`.

## 0.1.6

### Patch Changes

- 4c14808: Add a demo page where you can try the client in the browser with your own key, and use it as the npm homepage. The README's license line now names the copyright holder.

## 0.1.5

### Patch Changes

- 73b3276: README: link the google-places-autocomplete-hook demo page.

## 0.1.4

### Patch Changes

- 791ea66: README: step-by-step Google Cloud setup for a server key, and what PERMISSION_DENIED usually means.

## 0.1.3

### Patch Changes

- 833c007: README: name the legacy API error people search for, and fix the Pollen `request()` example, which is a GET with query parameters.

## 0.1.2

### Patch Changes

- 0193c3d: README: attribute the October 2026 legacy API change to Google's notice.

## 0.1.1

### Patch Changes

- 8dab6a3: Add maintainer details to the README and package metadata.

## 0.1.0

- First release: a fetch-based client for Places API (New), the Routes API, Geocoding, Address Validation, Elevation, Time Zone, Geolocation and Roads, with `request()` for any other Maps REST API, and `google-maps-fetch/compat`, a replacement for `@googlemaps/google-maps-services-js`.
