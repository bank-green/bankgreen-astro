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

export const GET: APIRoute = async ({ request, locals }) => {
  const cache = typeof caches === 'undefined' ? undefined : await caches.open('brands')
  const cacheKey = new URL('/api/brands', request.url).toString()

  const cached = await cache?.match(cacheKey)
  if (cached) return cached

  try {
    const response = await fetch(GRAPHQL_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: ALL_BRANDS_QUERY }),
    })

    const data = await response.json()
    const body = JSON.stringify(data)
    const headers = {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=300, s-maxage=3600',
    }

    if (cache && response.ok && data?.data?.brands?.edges) {
      locals.runtime.ctx.waitUntil(cache.put(cacheKey, new Response(body, { headers })))
    }

    return new Response(body, { status: 200, headers })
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
