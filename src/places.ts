import type { CallOptions, FieldOptions, Send } from './http'
import type {
  AutocompleteRequest,
  AutocompleteResponse,
  GetPlaceOptions,
  PhotoMedia,
  Place,
  SearchNearbyRequest,
  SearchNearbyResponse,
  SearchTextRequest,
  SearchTextResponse,
} from './types'
import { skuFor, withPlacesPrefix } from './sku'
import { newSessionToken } from './util'

const base = 'https://places.googleapis.com/v1'

// The cheapest useful field masks. Place Details in the Essentials tier; Text and Nearby Search have no
// Essentials tier with names or coordinates, so these are Pro. Ask for more fields and you pay for more.
export const placeFields = ['id', 'formattedAddress', 'location']
export const searchTextFields = ['places.id', 'places.displayName', 'places.formattedAddress', 'places.location', 'nextPageToken']
export const searchNearbyFields = ['places.id', 'places.displayName', 'places.formattedAddress', 'places.location', 'places.types']

const placePath = (id: string) => (id.startsWith('places/') ? id : `places/${encodeURIComponent(id)}`)

export interface PlaceSession {
  /** The token in use until the next get() */
  readonly token: string
  /** sessionToken is filled in for you */
  autocomplete(request: AutocompleteRequest, options?: FieldOptions): Promise<AutocompleteResponse>
  /** Fetches the place and ends the session; the next autocomplete starts a new one */
  get(id: string, options?: FieldOptions & Omit<GetPlaceOptions, 'sessionToken'>): Promise<Place>
}

export interface Places {
  /** Suggestions for what the user has typed so far. Pass sessionToken, or use session() */
  autocomplete: (request: AutocompleteRequest, options?: FieldOptions) => Promise<AutocompleteResponse>
  /** Place Details. Default fields: id, formattedAddress, location (Essentials) */
  get: (id: string, options?: FieldOptions & GetPlaceOptions) => Promise<Place>
  /** Text Search. Plain field names get the places. prefix */
  searchText: (request: SearchTextRequest, options?: FieldOptions) => Promise<SearchTextResponse>
  /** Nearby Search. Plain field names get the places. prefix */
  searchNearby: (request: SearchNearbyRequest, options?: FieldOptions) => Promise<SearchNearbyResponse>
  /** A short-lived image URL for a photo name from place.photos[].name */
  photo: (name: string, options?: CallOptions & { maxWidthPx?: number; maxHeightPx?: number }) => Promise<PhotoMedia>
  /** Groups autocomplete calls and the details call that follows into one billed session */
  session: () => PlaceSession
}

export function createPlaces(send: Send): Places {
  const autocomplete = ({ ...request }: AutocompleteRequest, { fields, ...call }: FieldOptions = {}) =>
    send<AutocompleteResponse>({ method: 'POST', url: `${base}/places:autocomplete`, body: request, fields }, call)

  const get = (
    id: string,
    { fields = placeFields, languageCode, regionCode, sessionToken, ...call }: FieldOptions & GetPlaceOptions = {},
  ) =>
    send<Place>(
      {
        method: 'GET',
        url: `${base}/${placePath(id)}`,
        query: { languageCode, regionCode, sessionToken },
        fields,
        sku: skuFor('get', fields),
      },
      call,
    )

  // plain names such as "id" get the places. prefix these two endpoints need
  const searchText = (request: SearchTextRequest, { fields = searchTextFields, ...call }: FieldOptions = {}) => {
    const mask = withPlacesPrefix(fields)
    return send<SearchTextResponse>(
      { method: 'POST', url: `${base}/places:searchText`, body: request, fields: mask, sku: skuFor('searchText', mask) },
      call,
    )
  }

  const searchNearby = (request: SearchNearbyRequest, { fields = searchNearbyFields, ...call }: FieldOptions = {}) => {
    const mask = withPlacesPrefix(fields)
    return send<SearchNearbyResponse>(
      { method: 'POST', url: `${base}/places:searchNearby`, body: request, fields: mask, sku: skuFor('searchNearby', mask) },
      call,
    )
  }

  /** A short-lived image URL for a photo name from place.photos[].name */
  const photo = (name: string, { maxWidthPx, maxHeightPx, ...call }: CallOptions & { maxWidthPx?: number; maxHeightPx?: number } = {}) =>
    send<PhotoMedia>(
      {
        method: 'GET',
        url: `${base}/${name}/media`,
        // Google needs at least one size
        query: { maxWidthPx: maxWidthPx ?? (maxHeightPx ? undefined : 800), maxHeightPx, skipHttpRedirect: true },
      },
      call,
    )

  /** Groups autocomplete calls and the details call that follows into one billed session */
  const session = (): PlaceSession => {
    let token = newSessionToken()
    return {
      get token() {
        return token
      },
      autocomplete: (request, options) => autocomplete({ ...request, sessionToken: token }, options),
      get: async (id, options) => {
        try {
          return await get(id, { ...options, sessionToken: token })
        } finally {
          token = newSessionToken()
        }
      },
    }
  }

  return { autocomplete, get, searchText, searchNearby, photo, session }
}
