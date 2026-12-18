import type { Env } from './env'
import { fail } from './http'
import { handleCreateOrder, handleShippingRate } from './orders'
import { handleOwner } from './owner'

/**
 * Cloudflare Worker: serves the static site from the ASSETS binding and handles /api/*.
 * wrangler.jsonc sends only /api/* here first, so pages stay fast static files.
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname.replace(/\/+$/, '') || '/'

    if (path.startsWith('/api/')) {
      try {
        if (path === '/api/orders' && request.method === 'POST') return await handleCreateOrder(request, env)
        if (path === '/api/shipping-rate' && request.method === 'POST') return await handleShippingRate(request, env)
        if (path.startsWith('/api/owner/')) return await handleOwner(request, env, path)
        return fail('Not found.', 404)
      } catch (error) {
        console.error('Unhandled API error', error)
        return fail('Something went wrong. Please try again.', 500)
      }
    }

    return env.ASSETS.fetch(request)
  },
}
