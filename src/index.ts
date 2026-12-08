import { createAddressValidation, type AddressValidation } from './addressvalidation'
import { createGeocoding, type Geocoding } from './geocode'
import { createTransport, type CallOptions, type ClientOptions, type Request } from './http'
import { createPlaces, type Places } from './places'
import { createRoutes, type Routes } from './routes'
import { createServices, type Services } from './services'

export interface MapsClient extends Services, Geocoding {
  places: Places
  routes: Routes
  addressValidation: AddressValidation
  /**
   * Any Google Maps Platform REST endpoint, with the key, field mask, retries, timeouts and errors handled.
   * The key goes in the X-Goog-Api-Key header, or in the query string with keyIn: 'query' for the older JSON APIs.
   */
  request: <T = unknown>(request: Request, call?: CallOptions) => Promise<T>
}

export function createClient(options: ClientOptions): MapsClient {
  const send = createTransport(options)
  return {
    places: createPlaces(send),
    routes: createRoutes(send),
    addressValidation: createAddressValidation(send),
    ...createGeocoding(send),
    ...createServices(send),
    /**
     * Any Google Maps Platform REST endpoint, with the key, field mask, retries, timeouts and errors handled.
     * The key goes in the X-Goog-Api-Key header, or in the query string with keyIn: 'query' for the older JSON APIs.
     */
    request: <T = unknown>(request: Request, call?: CallOptions) => send<T>(request, call),
  }
}

export {
  MapsError,
  type CallOptions,
  type ClientOptions,
  type FetchLike,
  type FieldOptions,
  type Request as MapsRequest,
  type RequestInfo,
  type ResponseInfo,
} from './http'
export { skuFor, type PlacesMethod, type PlacesSku } from './sku'
export { placeFields, searchNearbyFields, searchTextFields, type PlaceSession, type Places } from './places'
export { matrixFields, routeFields, type Routes } from './routes'
export { newSessionToken, seconds, toLatLng, toWaypoint } from './util'
export type * from './types'
