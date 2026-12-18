import { integrations } from './integrations'

/**
 * Column layout for each Google Sheet tab. Columns marked `sunilOnly` are
 * filled in by Sunil by hand. They are never collected from, or editable by,
 * customers.
 */
export interface SheetColumn {
  header: string
  sunilOnly?: boolean
  note?: string
}

const sunilColumns: SheetColumn[] = [
  { header: 'Status', sunilOnly: true, note: 'See order statuses below' },
  { header: 'Expected arrival', sunilOnly: true, note: 'Date or range. Sending this to the customer is a WhatsApp + SMS update.' },
  { header: 'Tracking link', sunilOnly: true, note: 'Added automatically by the Apps Script if missing' },
  { header: 'Internal notes', sunilOnly: true },
]

export const orderStatuses = {
  india: [
    'Order requested',
    'Delivery charge pending',
    'Awaiting payment',
    'Payment reported',
    'Paid',
    'Shipped',
    'Delivered',
    'Cancelled',
  ],
  international: [
    'Request received',
    'Quote sent',
    'Payment reported',
    'Paid',
    'Shipped',
    'Delivered',
    'Cancelled',
  ],
  custom: ['New', 'In discussion', 'Quoted', 'Closed'],
} as const

const orderCore: SheetColumn[] = [
  { header: 'Reference' },
  { header: 'Created at' },
  { header: 'Name' },
  { header: 'Mobile' },
  { header: 'Email' },
  { header: 'Address' },
  { header: 'City' },
  { header: 'Items (with special instructions)' },
  { header: 'Item subtotal (INR)' },
]

export const sheetTabs: { tab: string; columns: SheetColumn[] }[] = [
  {
    tab: integrations.sheetTabs.indiaOrders,
    columns: [
      ...orderCore,
      { header: 'State' },
      { header: 'PIN code' },
      { header: 'Delivery charge (INR)', sunilOnly: true, note: 'Blank until confirmed' },
      { header: 'Total (INR)', sunilOnly: true, note: '= Item subtotal + Delivery charge' },
      ...sunilColumns,
    ],
  },
  {
    tab: integrations.sheetTabs.internationalOrders,
    columns: [
      ...orderCore,
      { header: 'Country' },
      { header: 'State / province' },
      { header: 'Postal code' },
      { header: 'Cargo delivery charge (INR)', sunilOnly: true },
      { header: 'Payment link', sunilOnly: true, note: 'Sent to the customer on WhatsApp' },
      { header: 'Total (INR)', sunilOnly: true, note: '= Item subtotal + Cargo delivery charge' },
      ...sunilColumns,
    ],
  },
  {
    tab: integrations.sheetTabs.customRequests,
    columns: [
      { header: 'Created at' },
      { header: 'Name' },
      { header: 'Mobile' },
      { header: 'Email' },
      { header: 'City / country' },
      { header: 'Request' },
      { header: 'Status', sunilOnly: true },
      { header: 'Internal notes', sunilOnly: true },
    ],
  },
]
