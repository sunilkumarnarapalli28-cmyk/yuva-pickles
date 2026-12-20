import type { Metadata, Viewport } from 'next'
import { DM_Sans, Lora } from 'next/font/google'
import { Toaster } from '@/components/ui/sonner'
import { CartProvider } from '@/components/cart-provider'
import { CheckoutProvider } from '@/components/checkout-provider'
import { DraftBanner } from '@/components/draft-banner'
import { SiteHeader } from '@/components/site-header'
import { SiteFooter } from '@/components/site-footer'
import { WelcomeSplash } from '@/components/welcome-splash'
import { siteConfig } from '@/config/site'
import './globals.css'

const heading = Lora({
  subsets: ['latin'],
  variable: '--font-heading',
  display: 'swap',
})

const body = DM_Sans({
  subsets: ['latin'],
  variable: '--font-body',
  display: 'swap',
})

export const metadata: Metadata = {
  title: {
    default: `${siteConfig.name} | Tastes like home`,
    template: `%s | ${siteConfig.shortName}`,
  },
  description: siteConfig.description,
  robots: siteConfig.draftMode ? { index: false, follow: false } : undefined,
  icons: {
    icon: '/images/brand/yuva-logo.png',
    apple: '/images/brand/yuva-logo.png',
  },
}

export const viewport: Viewport = {
  themeColor: '#1b5a35',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${heading.variable} ${body.variable} bg-background`}>
      <body className="min-h-dvh antialiased">
        <CartProvider>
          <CheckoutProvider>
            <WelcomeSplash />
            <DraftBanner />
            <SiteHeader />
            <main id="main">{children}</main>
            <SiteFooter />
            <Toaster position="top-center" />
          </CheckoutProvider>
        </CartProvider>
      </body>
    </html>
  )
}