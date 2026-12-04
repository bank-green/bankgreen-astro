import type { APIRoute } from 'astro'

export const prerender = false

const GRAPHQL_ENDPOINT = 'https://data.bank.green/graphql'

const ALL_BRANDS_QUERY = `
  query BrandsByCountryQuery {
    brands {
      edges {
        node {
          name
          tag
          countries {
            code
          }
          stateLicensed {
            tag
            name
          }
          website
          aliases
          commentary {
            displayOnWebsite
            institutionType {
              name
            }
          }
        }
      }
    }
  }
`

const FRESH_MS = 60 * 60 * 1000

const HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'public, max-age=1200, s-maxage=10800',
}

async function fetchBrands() {
  const response = await fetch(GRAPHQL_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: ALL_BRANDS_QUERY }),
  })
  const data = await response.json()
  return { body: JSON.stringify(data), ok: response.ok && Boolean(data?.data?.brands?.edges) }
}

function store(cache: Cache, cacheKey: string, body: string) {
  const headers = { ...HEADERS, 'X-Cached-At': String(Date.now()) }
  return cache.put(cacheKey, new Response(body, { headers }))
}

async function refresh(cache: Cache, cacheKey: string) {
  try {
    const { body, ok } = await fetchBrands()
    if (ok) await store(cache, cacheKey, body)
  } catch (error) {
    console.error('Brands refresh error:', error)
  }
}

export const GET: APIRoute = async ({ request, locals }) => {
  const cache = typeof caches === 'undefined' ? undefined : await caches.open('brands')
  const cacheKey = new URL('/api/brands', request.url).toString()

  const cached = await cache?.match(cacheKey)
  if (cache && cached) {
    if (Date.now() - Number(cached.headers.get('X-Cached-At')) > FRESH_MS) {
      locals.runtime.ctx.waitUntil(refresh(cache, cacheKey))
    }
    return cached
  }

  try {
    const { body, ok } = await fetchBrands()

    if (cache && ok) {
      locals.runtime.ctx.waitUntil(store(cache, cacheKey, body))
    }

    return new Response(body, { status: 200, headers: HEADERS })
  } catch (error) {
    console.error('Brands API error:', error)
    return new Response(
      JSON.stringify({
        errors: [
          {
            message: error instanceof Error ? error.message : 'Failed to fetch brands',
          },
        ],
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    )
  }
}
