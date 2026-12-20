import Image from 'next/image'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { CollectionView } from '@/components/collection-view'
import { categories, discountRules, products } from '@/data/catalog'
import { whatsappUrl } from '@/config/site'

const steps = [
  {
    title: 'Choose what you like',
    body: 'Pick a pack size and add any special instructions.',
  },
  {
    title: 'Check out as a guest',
    body: 'For India orders, pay by UPI after the delivery charge is confirmed. For overseas orders, request a cargo quote.',
  },
  {
    title: 'Save your private order link',
    body: 'Open it any time to check your payment, quote, or expected arrival.',
  },
]

export default function HomePage() {
  const featured = products.filter((product) => product.featured)
  const nonVegOff = discountRules['non-veg-pickles'] ?? 0

  return (
    <>
      <section className="relative isolate overflow-hidden bg-primary text-primary-foreground">
        <Image
          src="/images/products/hero-mutton-pickle.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="-z-10 object-cover opacity-30"
        />
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-16 sm:py-24">
          <p className="text-sm font-semibold tracking-widest text-secondary uppercase">
            Tastes like home
          </p>
          <h1 className="max-w-2xl font-display text-4xl leading-[1.12] font-bold text-balance sm:text-6xl">
            Homemade pickles, snacks and sweets
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-primary-foreground/90 text-pretty">
            Small-batch veg and non-veg pickles from Sunil&apos;s kitchen, plus
            Andhra snacks and sweets. Shipped across India and abroad.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              size="lg"
              variant="secondary"
              className="h-12 px-6 text-base"
              render={<Link href="/non-veg-pickles/" />}
            >
              Shop Non-Veg Pickles
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="h-12 border-primary-foreground/60 bg-transparent px-6 text-base text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
              render={<Link href="/veg-pickles/" />}
            >
              Shop Veg Pickles
            </Button>
          </div>
          {nonVegOff > 0 && (
            <p className="w-fit rounded-full bg-accent px-4 py-1.5 text-sm font-semibold text-accent-foreground">
              {nonVegOff}% off all non-veg pickles
            </p>
          )}
        </div>
      </section>

      <section aria-labelledby="shop" className="mx-auto max-w-6xl px-4 py-12">
        <h2 id="shop" className="mb-6 font-display text-3xl font-bold">
          Shop by category
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((category) => (
            <li key={category.slug}>
              <Link
                href={`/${category.slug}/`}
                className="group flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-xs transition-shadow hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <div className="relative aspect-[4/3]">
                  <Image
                    src={category.image}
                    alt={category.imageAlt}
                    fill
                    sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="flex flex-1 flex-col gap-1 p-4">
                  <h3 className="font-display text-lg font-semibold">
                    {category.title}
                  </h3>
                  <p className="text-sm text-muted-foreground text-pretty">
                    {category.blurb}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {featured.length > 0 && (
        <section aria-labelledby="featured" className="mx-auto max-w-6xl px-4 pb-12">
          <h2 id="featured" className="mb-6 font-display text-3xl font-bold">
            Customer favourites
          </h2>
          <CollectionView products={featured} showFilters={false} />
        </section>
      )}

      <section aria-labelledby="how" className="bg-muted/60 py-12">
        <div className="mx-auto max-w-6xl px-4">
          <h2 id="how" className="mb-6 font-display text-3xl font-bold">
            How ordering works
          </h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.title} className="flex gap-4 rounded-xl border bg-card p-5">
                <span
                  aria-hidden="true"
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary font-display font-bold text-primary-foreground"
                >
                  {index + 1}
                </span>
                <div>
                  <h3 className="font-display text-lg font-semibold">{step.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground text-pretty">
                    {step.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="custom" className="mx-auto max-w-6xl px-4 py-12">
        <div className="flex flex-col items-start gap-4 rounded-xl border bg-card p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="custom" className="font-display text-2xl font-bold">
              Looking for something else?
            </h2>
            <p className="mt-1 text-muted-foreground">
              Ask for a pickle, snack or sweet that is not on the list.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              size="lg"
              className="h-11"
              render={<Link href="/custom-request/" />}
            >
              Make a custom request
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="h-11"
              render={
                <a
                  href={whatsappUrl('Hi YUVA, I have a question.')}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              }
            >
              WhatsApp Sunil
            </Button>
          </div>
        </div>
      </section>
    </>
  )
}