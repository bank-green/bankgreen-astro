import type { Bank } from '@lib/banks'
import { CURRENCY_TO_COUNTRIES } from '@lib/constants/switch-survey'
import { graphqlFetch } from '@lib/graphql'
import {
  BRANDS_BY_COUNTRY_QUERY,
  fetchAllBrandsWithCache,
  raceAllBrands,
} from '@lib/queries/brands'

interface BrandsResponse {
  brands: {
    edges: Array<{ node: Bank }>
  }
}

const countryRequests = new Map<string, Promise<Bank[]>>()

function filterByCountries(brands: Bank[], countries: string[]): Bank[] {
  const wanted = new Set(countries)
  return brands.filter((brand) => brand.countries?.some((c) => wanted.has(c.code)))
}

function queryCountry(country: string): Promise<Bank[]> {
  const inFlight = countryRequests.get(country)
  if (inFlight) return inFlight

  const request = graphqlFetch<BrandsResponse>(BRANDS_BY_COUNTRY_QUERY, { country })
    .then((data) =>
      (data?.brands?.edges ?? [])
        .map((edge) => edge.node)
        .filter((brand) => brand.commentary?.displayOnWebsite !== false)
    )
    .catch((error) => {
      countryRequests.delete(country)
      throw error
    })

  countryRequests.set(country, request)
  return request
}

export function fetchBanksForCountry(country: string): Promise<Bank[]> {
  return raceAllBrands(
    (allBrands) => filterByCountries(allBrands, [country]),
    () => queryCountry(country)
  )
}

export async function fetchBanksForCurrency(currency: string): Promise<Bank[]> {
  const countries = CURRENCY_TO_COUNTRIES[currency]
  if (!countries?.length) return []

  const allBrands = await fetchAllBrandsWithCache()
  if (allBrands.length) return filterByCountries(allBrands, countries)

  return countries.length === 1 ? fetchBanksForCountry(countries[0]) : []
}
