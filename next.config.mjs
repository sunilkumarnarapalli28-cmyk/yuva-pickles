/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static export: Cloudflare Pages serves ./out, and /functions adds the small server-side endpoints.
  // Dev skips export mode: with it, unknown URLs under [category] crash with a 500 instead of rendering not-found.
  output: process.env.NODE_ENV === 'production' ? 'export' : undefined,
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
}

export default nextConfig
