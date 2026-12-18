import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { Button } from '@/components/ui/button'

export const metadata: Metadata = {
  title: 'Page not found',
  robots: { index: false, follow: false },
}

export default function NotFound() {
  return (
    <section className="mx-auto flex min-h-[60dvh] max-w-xl flex-col items-center justify-center px-4 py-16 text-center">
      <Image
        src="/images/brand/yuva-logo.png"
        alt=""
        width={96}
        height={96}
        className="mb-6 size-24 object-contain"
      />
      <p className="text-sm font-semibold uppercase tracking-widest text-accent">Error 404</p>
      <h1 className="mt-2 font-display text-4xl font-bold text-balance sm:text-5xl">
        This jar is empty
      </h1>
      <p className="mt-4 text-pretty leading-relaxed text-muted-foreground">
        We couldn&apos;t find the page you were looking for. It may have moved, or the link might be
        mistyped. Let&apos;s get you back to something tasty.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Button size="lg" className="h-10 px-5" render={<Link href="/" />}>
          Back to home
        </Button>
        <Button variant="outline" size="lg" className="h-10 px-5" render={<Link href="/cart/" />}>
          View cart
        </Button>
      </div>
    </section>
  )
}
