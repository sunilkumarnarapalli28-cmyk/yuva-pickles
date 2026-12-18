/**
 * THE one editable data source for the shop.
 *
 * - Prices below are the ORIGINAL prices in INR, taken from the price-list
 *   images supplied for the draft. Treat them as draft prices until Sunil
 *   confirms them (the veg list is marked "suggested retail" by its author).
 * - Discounts are NOT stored per product. See `discountRules` below.
 * - A size with `available: false` shows as "Sold out" and cannot be bought.
 * - `image` is optional. Products without one show a clearly marked placeholder.
 * - Descriptions are draft copy for Sunil to review and rewrite in his own words.
 */

export type CategorySlug = 'veg-pickles' | 'non-veg-pickles' | 'snacks' | 'sweets'

export interface PackSize {
  id: string
  label: string
  /** Used for shipping weight only. Estimates for piece-based items. */
  grams: number
  /** Original price in INR. */
  price: number
  available: boolean
}

export interface Product {
  slug: string
  name: string
  category: CategorySlug
  description: string
  image?: string
  sizes: PackSize[]
  featured?: boolean
}

export interface Category {
  slug: CategorySlug
  title: string
  blurb: string
  image: string
  imageAlt: string
  kind: 'pickle' | 'snack' | 'sweet'
}

/** Percent off every AVAILABLE size in the category. Everything else is full price. */
export const discountRules: Partial<Record<CategorySlug, number>> = {
  'non-veg-pickles': 10,
}

export const categories: Category[] = [
  {
    slug: 'veg-pickles',
    title: 'Veg Pickles',
    blurb: 'Mango, gongura, lemon and more, made the way home kitchens do.',
    image: '/images/products/mango-avakaya.jpg',
    imageAlt: 'A bowl of red mango avakaya pickle',
    kind: 'pickle',
  },
  {
    slug: 'non-veg-pickles',
    title: 'Non-Veg Pickles',
    blurb: 'Chicken, mutton, prawns and fish pickles in homemade masala.',
    image: '/images/products/hero-mutton-pickle.jpg',
    imageAlt: 'A clay bowl of homemade mutton pickle beside a wooden spoon',
    kind: 'pickle',
  },
  {
    slug: 'snacks',
    title: 'Snacks',
    blurb: 'Crisp, savoury murukulu, chekkalu, mixture and chakodi.',
    image: '/images/products/murukulu.jpg',
    imageAlt: 'Golden spiral murukulu snacks',
    kind: 'snack',
  },
  {
    slug: 'sweets',
    title: 'Sweets',
    blurb: 'Putarekulu, ariselu, sunnundalu and other festival favourites.',
    image: '/images/products/sunnundalu.jpg',
    imageAlt: 'Sesame sunnundalu laddus in a clay bowl',
    kind: 'sweet',
  },
]

const pickleSizes = (p250: number, p500: number, p1kg: number): PackSize[] => [
  { id: '250g', label: '250 g', grams: 250, price: p250, available: true },
  { id: '500g', label: '500 g', grams: 500, price: p500, available: true },
  { id: '1kg', label: '1 kg', grams: 1000, price: p1kg, available: true },
]

const single = (label: string, grams: number, price: number): PackSize[] => [
  { id: 'standard', label, grams, price, available: true },
]

const img = (name: string) => `/images/products/${name}.jpg`

export const products: Product[] = [
  // ---------------------------------------------------------------- Veg pickles
  {
    slug: 'mango-avakaya',
    name: 'Mango Avakaya',
    category: 'veg-pickles',
    description:
      'The classic Andhra raw-mango pickle: tangy mango pieces coated in a fiery chilli, mustard and oil masala. Best with hot rice and ghee.',
    image: img('mango-avakaya'),
    sizes: pickleSizes(150, 280, 540),
    featured: true,
  },
  {
    slug: 'gongura-pickle',
    name: 'Gongura Pickle',
    category: 'veg-pickles',
    description:
      'Sour gongura (roselle) leaves cooked down with red chilli and garlic into a deep, tangy pickle that is a staple on Telugu tables.',
    image: img('gongura'),
    sizes: pickleSizes(140, 260, 500),
  },
  {
    slug: 'tomato-pickle',
    name: 'Tomato Pickle',
    category: 'veg-pickles',
    description:
      'Ripe tomatoes slow-cooked with chilli, tamarind and spices until thick and glossy. Good on dosa, idli or stirred into curd rice.',
    image: img('tomato'),
    sizes: pickleSizes(140, 260, 500),
  },
  {
    slug: 'lemon-pickle',
    name: 'Lemon Pickle',
    category: 'veg-pickles',
    description:
      'Lemon pieces cured with salt and spices for a bright, sharp, salty bite. A small spoonful lifts any plain meal.',
    image: img('lemon'),
    sizes: pickleSizes(140, 260, 500),
  },
  {
    slug: 'amla-pickle',
    name: 'Amla (Usirikaya) Pickle',
    category: 'veg-pickles',
    description:
      'Tart Indian gooseberry (usirikaya) pieces in a spiced, oil-rich masala. Sour, a little bitter, and very moreish.',
    sizes: pickleSizes(150, 280, 540),
  },
  {
    slug: 'ginger-pickle',
    name: 'Ginger (Allam) Pickle',
    category: 'veg-pickles',
    description:
      'Fresh ginger (allam) cooked in a warming chilli and tamarind masala. Sharp, spicy and sweet-sour in one bite.',
    image: img('ginger'),
    sizes: pickleSizes(150, 280, 540),
  },
  {
    slug: 'garlic-pickle',
    name: 'Garlic (Vellulli) Pickle',
    category: 'veg-pickles',
    description:
      'Whole garlic cloves (vellulli) soaked in a robust chilli masala until soft and mellow. Strong, savoury and addictive.',
    image: img('garlic'),
    sizes: pickleSizes(150, 280, 540),
  },
  {
    slug: 'green-chilli-pickle',
    name: 'Green Chilli Pickle',
    category: 'veg-pickles',
    description:
      'Slit green chillies stuffed and cured with mustard and spices. Fresh, sharp heat for people who like their pickle hot.',
    image: img('green-chilli'),
    sizes: pickleSizes(140, 260, 500),
  },
  {
    slug: 'red-chilli-pickle',
    name: 'Red Chilli Pickle',
    category: 'veg-pickles',
    description:
      'Plump red chillies prepared in a tangy masala. Deep red, fiery and made for those who want serious heat.',
    sizes: pickleSizes(140, 260, 500),
  },
  {
    slug: 'chintakaya-pickle',
    name: 'Chintakaya Pickle',
    category: 'veg-pickles',
    description:
      'Raw tamarind (chintakaya) pickled with chilli and spices. Intensely sour with a rustic, old-fashioned flavour.',
    sizes: pickleSizes(150, 280, 540),
  },
  {
    slug: 'pudina-pickle',
    name: 'Pudina Pickle',
    category: 'veg-pickles',
    description:
      'Fresh mint (pudina) cooked into a cool, aromatic pickle with a gentle chilli kick. A lighter option for everyday meals.',
    sizes: pickleSizes(140, 260, 500),
  },
  {
    slug: 'mixed-vegetable-pickle',
    name: 'Mixed Vegetable Pickle',
    category: 'veg-pickles',
    description:
      'A medley of seasonal vegetables in a single spicy, tangy masala. A good first jar if you want to try a bit of everything.',
    image: img('mixed-vegetable'),
    sizes: pickleSizes(150, 280, 540),
  },

  // ------------------------------------------------------------ Non-veg pickles
  {
    slug: 'chicken-pickle',
    name: 'Chicken Pickle',
    category: 'non-veg-pickles',
    description:
      'Juicy chicken pieces fried and preserved in homemade chilli powder, masalalu and pure ganuga oil. Our everyday favourite.',
    image: img('chicken'),
    sizes: pickleSizes(300, 600, 1200),
    featured: true,
  },
  {
    slug: 'boneless-chicken-pickle',
    name: 'Boneless Chicken Pickle',
    category: 'non-veg-pickles',
    description:
      'The same homemade masala as our chicken pickle, made with boneless pieces so every spoonful is all meat.',
    sizes: pickleSizes(350, 700, 1400),
  },
  {
    slug: 'mutton-pickle',
    name: 'Mutton Pickle',
    category: 'non-veg-pickles',
    description:
      'Tender mutton pieces slow-cooked in a dark, spicy masala and sealed in oil. Rich, hearty and made for special meals.',
    image: img('mutton'),
    sizes: pickleSizes(500, 1000, 2000),
  },
  {
    slug: 'prawns-pickle',
    name: 'Prawns Pickle',
    category: 'non-veg-pickles',
    description:
      'Whole prawns fried and tossed in a tangy red masala. Firm, spicy and full of coastal flavour.',
    image: img('prawns'),
    sizes: pickleSizes(400, 800, 1600),
    featured: true,
  },
  {
    slug: 'fish-pickle',
    name: 'Fish Pickle',
    category: 'non-veg-pickles',
    description:
      'Boneless fish pieces fried crisp and coated in a spicy homemade masala. Easy to eat and full of flavour.',
    image: img('fish'),
    sizes: pickleSizes(350, 700, 1400),
  },
  {
    slug: 'crab-pickle',
    name: 'Crab Pickle',
    category: 'non-veg-pickles',
    description:
      'Crab prepared in a bold chilli and spice masala. A rich, indulgent pickle for seafood lovers.',
    image: img('crab'),
    sizes: pickleSizes(500, 1000, 2000),
  },
  {
    slug: 'gongura-chicken-pickle',
    name: 'Gongura Chicken Pickle',
    category: 'non-veg-pickles',
    description:
      'Chicken cooked together with sour gongura leaves, a much-loved Andhra pairing of tang and spice.',
    image: img('gongura-chicken'),
    sizes: pickleSizes(350, 700, 1400),
  },
  {
    slug: 'gongura-mutton-pickle',
    name: 'Gongura Mutton Pickle',
    category: 'non-veg-pickles',
    description:
      'Tender mutton with tangy gongura in a deep red masala. Bold, sour and spicy, and a big favourite for festival meals.',
    image: img('gongura-mutton'),
    sizes: pickleSizes(550, 1100, 2200),
    featured: true,
  },
  {
    slug: 'gongura-prawns-pickle',
    name: 'Gongura Prawns Pickle',
    category: 'non-veg-pickles',
    description:
      'Prawns combined with sour gongura leaves and chilli masala for a sharp, tangy, coastal-style pickle.',
    image: img('gongura-prawns'),
    sizes: pickleSizes(450, 900, 1800),
  },
  {
    slug: 'korameenu-pickle',
    name: 'Korameenu Pickle',
    category: 'non-veg-pickles',
    description:
      'Korameenu (murrel fish) in a robust homemade masala. A prized fish pickle with a rich, distinctive flavour.',
    image: img('korameenu'),
    sizes: pickleSizes(450, 900, 1800),
  },
  {
    slug: 'mixed-non-veg-pickle',
    name: 'Mixed Non-Veg Pickle',
    category: 'non-veg-pickles',
    description:
      'A combination of non-veg favourites in one jar, bound together in a spicy homemade masala.',
    image: img('mixed-non-veg'),
    sizes: pickleSizes(450, 900, 1800),
  },
  {
    slug: 'mutton-keema-pickle',
    name: 'Mutton Keema Pickle',
    category: 'non-veg-pickles',
    description:
      'Minced mutton cooked down with chilli and spices into a rich, spoonable pickle. Lovely with rice, roti or toast.',
    image: img('mutton-keema'),
    sizes: pickleSizes(450, 900, 1800),
  },
  {
    slug: 'natu-kodi-pickle',
    name: 'Natu Kodi Pickle',
    category: 'non-veg-pickles',
    description:
      'Country chicken (natu kodi) cooked in a spicy homemade masala. Firmer and more flavourful than regular chicken.',
    image: img('natu-kodi'),
    sizes: pickleSizes(400, 800, 1600),
  },
  {
    slug: 'nethallu-pickle',
    name: 'Nethallu Pickle',
    category: 'non-veg-pickles',
    description:
      'Small anchovy-style fish (nethallu) fried and preserved in chilli masala. Crunchy, salty and very Andhra.',
    image: img('nethallu'),
    sizes: pickleSizes(350, 700, 1400),
  },
  {
    slug: 'pandugappa-fish-pickle',
    name: 'Pandugappa Fish Pickle',
    category: 'non-veg-pickles',
    description:
      'Pandugappa (pomfret-style) fish pieces fried and coated in a spicy masala, rich and full-bodied.',
    image: img('pandugappa-fish'),
    sizes: pickleSizes(400, 800, 1600),
  },
  {
    slug: 'tuna-fish-pickle',
    name: 'Tuna Fish Pickle',
    category: 'non-veg-pickles',
    description:
      'Meaty tuna chunks cooked in a dark, spicy masala. Dense, savoury and satisfying.',
    image: img('tuna-fish'),
    sizes: pickleSizes(400, 800, 1600),
  },

  // --------------------------------------------------------------------- Snacks
  {
    slug: 'jantikalu',
    name: 'Jantikalu',
    category: 'snacks',
    description:
      'Twisted, crunchy rice-flour snacks fried until golden. A traditional tea-time favourite.',
    image: img('jantikalu'),
    sizes: single('250 g', 250, 90),
  },
  {
    slug: 'murukulu',
    name: 'Murukulu',
    category: 'snacks',
    description:
      'Crisp spiral murukulu made from rice flour and spices, fried fresh. Light, crunchy and a festival must-have.',
    image: img('murukulu'),
    sizes: single('250 g', 250, 90),
    featured: true,
  },
  {
    slug: 'chekkalu',
    name: 'Chekkalu',
    category: 'snacks',
    description:
      'Flat, crisp rice-flour discs flecked with herbs and chilli. Satisfyingly crunchy and mildly spicy.',
    image: img('chekkalu'),
    sizes: single('250 g', 250, 90),
  },
  {
    slug: 'mixture',
    name: 'Mixture',
    category: 'snacks',
    description:
      'A savoury mix of crisp sev, peanuts and curry leaves in a spicy seasoning. Perfect with evening tea.',
    image: img('mixture'),
    sizes: single('200 g', 200, 80),
  },
  {
    slug: 'chakodi',
    name: 'Chakodi',
    category: 'snacks',
    description:
      'Crunchy fried sticks with a savoury, spiced coating. Easy to munch and hard to stop.',
    image: img('chakodi'),
    sizes: single('250 g', 250, 100),
  },

  // --------------------------------------------------------------------- Sweets
  {
    slug: 'putarekulu',
    name: 'Putarekulu',
    category: 'sweets',
    description:
      'Paper-thin rice-starch sheets layered with sugar, ghee and pistachios. A famous Andhra sweet, sold by the piece.',
    image: img('putarekulu'),
    sizes: single('1 piece', 60, 40),
  },
  {
    slug: 'ariselu',
    name: 'Ariselu',
    category: 'sweets',
    description:
      'Traditional rice-and-jaggery sweet discs with a chewy centre and crisp edge, made for festivals.',
    image: img('ariselu'),
    sizes: single('250 g', 250, 110),
  },
  {
    slug: 'sunnundalu',
    name: 'Sunnundalu',
    category: 'sweets',
    description:
      'Rich urad dal laddus rolled with ghee and sugar. Soft, nutty and very satisfying.',
    image: img('sunnundalu'),
    sizes: single('250 g', 250, 180),
  },
  {
    slug: 'kajjikayalu',
    name: 'Kajjikayalu',
    category: 'sweets',
    description:
      'Crisp, half-moon pastries filled with a sweet coconut mixture. A classic festival sweet.',
    image: img('kajjikayalu'),
    sizes: single('250 g', 250, 120),
  },
  {
    slug: 'bobbatlu',
    name: 'Bobbatlu',
    category: 'sweets',
    description:
      'Soft flatbreads stuffed with a sweet lentil-jaggery filling and cooked with ghee. Sold by the piece.',
    image: img('bobbatlu'),
    sizes: single('1 piece', 100, 120),
  },
  {
    slug: 'ravva-laddu',
    name: 'Ravva Laddu',
    category: 'sweets',
    description:
      'Soft semolina laddus with ghee, sugar and cardamom. Lightly sweet and melt-in-the-mouth.',
    image: img('ravva-laddu'),
    sizes: single('250 g', 250, 160),
  },
  {
    slug: 'kesari',
    name: 'Kesari',
    category: 'sweets',
    description:
      'Golden semolina sweet made with ghee, saffron colour and cashews. Warm, rich and fragrant.',
    image: img('kesari'),
    sizes: single('250 g', 250, 140),
  },
]

const productMap = new Map(products.map((p) => [p.slug, p]))
const categoryMap = new Map(categories.map((c) => [c.slug, c]))

export const getProduct = (slug: string) => productMap.get(slug)
export const getCategory = (slug: string) => categoryMap.get(slug as CategorySlug)
export const productsIn = (...slugs: CategorySlug[]) =>
  products.filter((p) => slugs.includes(p.category))
