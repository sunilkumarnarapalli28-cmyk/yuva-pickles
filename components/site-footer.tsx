import Image from 'next/image'
import Link from 'next/link'
import { siteConfig, whatsappUrl } from '@/config/site'
import { navLinks } from '@/config/nav'

export function SiteFooter() {
  return (
    <footer id="contact" className="mt-16 bg-primary text-primary-foreground">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-3">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <Image
              src="/images/brand/yuva-logo.png"
              alt=""
              width={56}
              height={56}
              className="size-14 rounded-full bg-white p-0.5"
            />
            <div>
              <p className="font-display text-xl font-bold">YUVA</p>
              <p className="text-sm text-primary-foreground/80">Tastes like home</p>
            </div>
          </div>
          <p className="max-w-xs text-sm leading-relaxed text-primary-foreground/80">
            Homemade pickles, snacks and sweets, freshly prepared to order and shipped across India and abroad.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <h2 className="font-display text-lg font-semibold">Shop</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {navLinks.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="text-primary-foreground/85 underline-offset-4 hover:underline">
                  {l.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/custom-request/" className="text-primary-foreground/85 underline-offset-4 hover:underline">
                Custom request
              </Link>
            </li>
          </ul>
        </div>

        <div className="flex flex-col gap-3">
          <h2 className="font-display text-lg font-semibold">Contact Sunil</h2>
          <ul className="flex flex-col gap-2 text-sm text-primary-foreground/85">
            <li>
              WhatsApp:{' '}
              <a
                href={whatsappUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary-foreground underline underline-offset-4"
              >
                {siteConfig.contact.whatsappDisplay}
              </a>
            </li>
            <li>
              Email:{' '}
              <a
                href={`mailto:${siteConfig.contact.email}`}
                className="break-all font-medium text-primary-foreground underline underline-offset-4"
              >
                {siteConfig.contact.email}
              </a>
            </li>
            <li>Shop: {siteConfig.placeholders.shopAddress}</li>
            <li>FSSAI: {siteConfig.placeholders.fssaiNumber}</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-primary-foreground/15 px-4 py-4 text-center text-xs text-primary-foreground/70">
        &copy; {new Date().getFullYear()} {siteConfig.name}. Prices in Indian rupees.
      </div>
    </footer>
  )
}
