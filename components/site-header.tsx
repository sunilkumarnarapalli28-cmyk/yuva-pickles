'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { MenuIcon, ShoppingCartIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useCart } from '@/components/cart-provider'
import { siteConfig, whatsappUrl } from '@/config/site'
import { navLinks } from '@/config/nav'

export function SiteHeader() {
  const { totals, ready } = useCart()
  const [open, setOpen] = useState(false)
  const count = ready ? totals.count : 0

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger
            render={<Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu" />}
          >
            <MenuIcon />
          </SheetTrigger>
          <SheetContent side="left" className="gap-0">
            <SheetHeader>
              <SheetTitle className="font-display text-lg">{siteConfig.name}</SheetTitle>
            </SheetHeader>
            <nav aria-label="Mobile" className="flex flex-col px-4 pb-4">
              {[{ href: '/', label: 'Home' }, ...navLinks].map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className="border-b py-3 text-base font-medium"
                >
                  {l.label}
                </Link>
              ))}
              <Link href="/custom-request/" onClick={() => setOpen(false)} className="border-b py-3 text-base font-medium">
                Custom request
              </Link>
              <div className="mt-4 flex gap-2">
                <Button variant="outline" className="flex-1" render={<Link href="/login/" onClick={() => setOpen(false)} />}>
                  Log in
                </Button>
                <Button className="flex-1" render={<Link href="/signup/" onClick={() => setOpen(false)} />}>
                  Sign up
                </Button>
              </div>
              <Button
                variant="secondary"
                className="mt-2"
                render={<a href={whatsappUrl('Hi YUVA, I have a question.')} target="_blank" rel="noopener noreferrer" />}
              >
                Chat on WhatsApp
              </Button>
            </nav>
          </SheetContent>
        </Sheet>

        <Link href="/" className="flex items-center gap-2.5" aria-label={`${siteConfig.name} home`}>
          <Image
            src="/images/brand/yuva-logo.png"
            alt=""
            width={44}
            height={44}
            priority
            className="size-10 rounded-full sm:size-11"
          />
          <span className="flex flex-col leading-none">
            <span className="font-display text-xl font-extrabold tracking-tight text-accent">YUVA</span>
            <span className="text-[0.7rem] font-medium text-muted-foreground">Homemade Pickles</span>
          </span>
        </Link>

        <nav aria-label="Main" className="ml-6 hidden items-center gap-1 md:flex">
          {navLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="rounded-md px-3 py-2 text-sm font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground"
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" className="hidden md:inline-flex" render={<Link href="/login/" />}>
            Log in
          </Button>
          <Button variant="outline" className="hidden md:inline-flex" render={<Link href="/signup/" />}>
            Sign up
          </Button>
          <Button variant="default" size="icon" className="relative ml-1" render={<Link href="/cart/" />} aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`}>
            <ShoppingCartIcon />
            {count > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex min-w-5 items-center justify-center rounded-full bg-accent px-1 text-xs font-bold text-accent-foreground">
                {count}
              </span>
            )}
          </Button>
        </div>
      </div>
    </header>
  )
}
