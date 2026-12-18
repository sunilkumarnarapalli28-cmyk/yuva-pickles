/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static export: Cloudflare Pages serves ./out, and /functions adds the small server-side endpoints.
  output: 'export',
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
}

export default nextConfig
