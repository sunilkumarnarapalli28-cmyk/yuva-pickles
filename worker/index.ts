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
import { handleRazorpayTestCheckout, handleRazorpayTestConfirmation } from './razorpay-test'
import {
  handleRazorpayLiveCheckout, handleRazorpayLiveConfirmation, handleRazorpayLiveWebhook,
  recordRazorpayLiveReceipt, type RazorpayLiveReceipt,
} from './razorpay-live'

export default {
  async queue(batch: { messages: readonly { body: RazorpayLiveReceipt; ack(): void; retry(): void }[] }, env: Env) {
    for (const message of batch.messages) {
      const result = await recordRazorpayLiveReceipt(env, message.body)
      if (result) message.ack()
      else message.retry()
    }
  },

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
        if (path === '/api/orders/razorpay-test/checkout' && request.method === 'POST') {
          return await handleRazorpayTestCheckout(request, env)
        }
        if (path === '/api/orders/razorpay-test/confirm' && request.method === 'POST') {
          return await handleRazorpayTestConfirmation(request, env)
        }
        if (path === '/api/orders/razorpay-live/checkout' && request.method === 'POST') {
          return await handleRazorpayLiveCheckout(request, env)
        }
        if (path === '/api/orders/razorpay-live/confirm' && request.method === 'POST') {
          return await handleRazorpayLiveConfirmation(request, env)
        }
        if (path === '/api/razorpay/webhook' && request.method === 'POST') {
          return await handleRazorpayLiveWebhook(request, env)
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
