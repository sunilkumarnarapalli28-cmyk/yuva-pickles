import Image from 'next/image'
import { Button } from '@/components/ui/button'
import { integrations, isUpiReady } from '@/config/integrations'
import { whatsappUrl } from '@/config/site'
import { inr } from '@/lib/pricing'

export function UpiOrderPayment({ reference, total }: { reference: string; total: number }) {
  if (!isUpiReady()) {
    return (
      <div className="grid justify-items-start gap-3 text-sm">
        <p>UPI payment is temporarily unavailable. Contact Sunil for payment instructions.</p>
        <Button variant="outline" render={<a href={whatsappUrl(`Hi YUVA, how can I pay for order ${reference}?`)} target="_blank" rel="noopener noreferrer" />}>
          Contact Sunil
        </Button>
      </div>
    )
  }

  const { upiId, payeeName, qrImagePath } = integrations.upi
  const details = new URLSearchParams({ pa: upiId, pn: payeeName, am: total.toFixed(2), cu: 'INR', tn: reference })

  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
      <Image src={qrImagePath} alt={`UPI QR code for ${payeeName}`} width={180} height={180} className="mx-auto rounded-lg border p-2 sm:mx-0" />
      <div className="grid gap-3 text-sm">
        <p>Pay <strong>{inr(total)}</strong> to <strong className="break-all">{upiId}</strong>. If you scan the QR, enter the amount and use <strong>{reference}</strong> as the payment note.</p>
        <Button className="h-11 sm:w-fit" render={<a href={`upi://pay?${details.toString()}`} />}>Pay with UPI app</Button>
        <p className="text-muted-foreground">Pay once. Sunil will mark the order paid after verifying the payment.</p>
      </div>
    </div>
  )
}
