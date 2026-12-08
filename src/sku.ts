// Which Places API (New) billing tier (SKU) a field mask falls in, from Google's tables:
// https://developers.google.com/maps/billing-and-pricing/sku-details/places
// https://developers.google.com/maps/documentation/places/web-service/data-fields
// A request is billed at the highest tier among the fields it asks for.

export type PlacesSku = 'Essentials IDs Only' | 'Essentials' | 'Pro' | 'Enterprise' | 'Enterprise + Atmosphere'

/** The Places methods a field mask bills */
export type PlacesMethod = 'get' | 'searchText' | 'searchNearby'

const order: PlacesSku[] = ['Essentials IDs Only', 'Essentials', 'Pro', 'Enterprise', 'Enterprise + Atmosphere']

const idsOnly = ['attributions', 'consumerAlert', 'id', 'movedPlace', 'movedPlaceId', 'name', 'photos']

const essentials = [
  'addressComponents',
  'addressDescriptor',
  'adrFormatAddress',
  'formattedAddress',
  'location',
  'plusCode',
  'postalAddress',
  'shortFormattedAddress',
  'types',
  'viewport',
]

const pro = [
  'accessibilityOptions',
  'businessStatus',
  'containingPlaces',
  'displayName',
  'entrances',
  'googleMapsLinks',
  'googleMapsTypeLabel',
  'googleMapsUri',
  'iconBackgroundColor',
  'iconMaskBaseUri',
  'navigationPoints',
  'openingDate',
  'primaryType',
  'primaryTypeDisplayName',
  'pureServiceAreaBusiness',
  'subDestinations',
  'timeZone',
  'utcOffsetMinutes',
]

const enterprise = [
  'currentOpeningHours',
  'currentSecondaryOpeningHours',
  'internationalPhoneNumber',
  'nationalPhoneNumber',
  'priceLevel',
  'priceRange',
  'rating',
  'regularOpeningHours',
  'regularSecondaryOpeningHours',
  'transitStation',
  'userRatingCount',
  'websiteUri',
]

const atmosphere = [
  'allowsDogs',
  'curbsidePickup',
  'delivery',
  'dineIn',
  'editorialSummary',
  'evChargeAmenitySummary',
  'evChargeOptions',
  'fuelOptions',
  'generativeSummary',
  'goodForChildren',
  'goodForGroups',
  'goodForWatchingSports',
  'liveMusic',
  'menuForChildren',
  'neighborhoodSummary',
  'outdoorSeating',
  'parkingOptions',
  'paymentOptions',
  'reservable',
  'restroom',
  'reviews',
  'reviewSummary',
  'routingSummaries',
  'servesBeer',
  'servesBreakfast',
  'servesBrunch',
  'servesCocktails',
  'servesCoffee',
  'servesDessert',
  'servesDinner',
  'servesLunch',
  'servesVegetarianFood',
  'servesWine',
  'takeout',
]

const tiers = (entries: [PlacesSku, string[]][]) => {
  const map = new Map<string, PlacesSku>()
  for (const [sku, fields] of entries) for (const field of fields) map.set(field, sku)
  return map
}

const shared: [PlacesSku, string[]][] = [
  ['Enterprise', enterprise],
  ['Enterprise + Atmosphere', atmosphere],
]

const byMethod: Record<PlacesMethod, Map<string, PlacesSku>> = {
  get: tiers([['Essentials IDs Only', idsOnly], ['Essentials', essentials], ['Pro', pro], ...shared]),
  // Text Search has an IDs Only tier but no Essentials: photos and the Essentials fields bill at Pro
  searchText: tiers([
    ['Essentials IDs Only', [...idsOnly.filter((f) => f !== 'photos'), 'nextPageToken']],
    ['Pro', [...essentials, ...pro, 'photos', 'searchUri']],
    ...shared,
  ]),
  // Nearby Search starts at Pro, IDs included
  searchNearby: tiers([['Pro', [...idsOnly, ...essentials, ...pro]], ...shared]),
}

/** Field names from a mask, without the places. prefix or sub-fields (displayName.text -> displayName) */
const names = (fields: string | readonly string[]) =>
  (typeof fields === 'string' ? fields.split(',') : fields)
    .map(
      (f) =>
        f
          .trim()
          .replace(/^places\./, '')
          .split('.')[0],
    )
    .filter(Boolean)

/**
 * The billing tier a field mask puts a Places call in: the highest tier among its fields.
 * A field this table doesn't know, and the "*" wildcard, count as the top tier, so a mask never looks cheaper than it is.
 */
export function skuFor(method: PlacesMethod, fields: string | readonly string[]): PlacesSku {
  const table = byMethod[method]
  let highest = 0
  for (const name of names(fields)) {
    const sku = table.get(name)
    highest = Math.max(highest, sku ? order.indexOf(sku) : order.length - 1)
  }
  return order[highest]
}

// in Text and Nearby Search responses these sit next to places[], not inside it
const topLevel = new Set(['nextPageToken', 'searchUri', 'routingSummaries', 'contextualContents', '*'])

/** Adds the places. prefix that Text and Nearby Search field masks need, so plain names work as in places.get */
export const withPlacesPrefix = (fields: string | readonly string[]): string[] =>
  (typeof fields === 'string' ? fields.split(',') : fields)
    .map((f) => f.trim())
    .filter(Boolean)
    .map((f) => (f.startsWith('places.') || topLevel.has(f.split('.')[0]) ? f : `places.${f}`))
