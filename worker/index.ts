import type { Env } from './env'
import { handleIndiaArrival } from './dispatch'
import { fail } from './http'
import {
  handleInternationalCreate,
  handleInternationalQuote,
  handleInternationalStatus,
} from './international'
import { handleCreateOrder, handleIndiaOrderStatus, handleShippingRate } from './orders'
import { handleOwner } from './owner'

export default {
  async fetch(
    request: Request,
    env: Env,
    ctx: { waitUntil(promise: Promise<unknown>): void },
  ): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname.replace(/\/+$/, '') || '/'

    if (path.startsWith('/api/')) {
      try {
        if (path === '/api/orders' && request.method === 'POST') {
          return await handleCreateOrder(request, env)
        }
        if (path === '/api/orders/status' && request.method === 'POST') {
          return await handleIndiaOrderStatus(request, env)
        }
        if (path === '/api/shipping-rate' && request.method === 'POST') {
          return await handleShippingRate(request, env)
        }
        if (path === '/api/international/orders' && request.method === 'POST') {
          return await handleInternationalCreate(request, env, ctx)
        }
        if (path === '/api/international/status' && request.method === 'POST') {
          return await handleInternationalStatus(request, env)
        }
        if (path === '/api/internal/international-quote' && request.method === 'POST') {
          return await handleInternationalQuote(request, env)
        }
        if (path === '/api/internal/india-arrival' && request.method === 'POST') {
          return await handleIndiaArrival(request, env)
        }
        if (path.startsWith('/api/owner/')) {
          return await handleOwner(request, env, path)
        }
        return fail('Not found.', 404)
      } catch (error) {
        console.error('Unhandled API error', error)
        return fail('Something went wrong. Please try again.', 500)
      }
    }

    return env.ASSETS.fetch(request)
  },
}
