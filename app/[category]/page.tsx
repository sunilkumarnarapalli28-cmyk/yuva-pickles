import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { CollectionView } from '@/components/collection-view'
import { categories, getCategory, productsIn } from '@/data/catalog'

export const dynamicParams = false

export function generateStaticParams() {
  return categories.map((c) => ({ category: c.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const { category } = await params
  const c = getCategory(category)
  if (!c) return {}
  return { title: c.title, description: c.blurb }
}

export default async function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params
  const c = getCategory(category)
  if (!c) notFound()
  const list = productsIn(c.slug)

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-muted-foreground">
        <Link href="/" className="underline-offset-4 hover:underline">Home</Link> / <span aria-current="page">{c.title}</span>
      </nav>
      <header className="mb-8 flex flex-col gap-2">
        <h1 className="font-display text-3xl font-bold text-balance sm:text-4xl">{c.title}</h1>
        <p className="max-w-2xl text-pretty text-muted-foreground">{c.blurb}</p>
      </header>
      <CollectionView products={list} showFilters={c.kind === 'pickle'} />
    </div>
  )
}
