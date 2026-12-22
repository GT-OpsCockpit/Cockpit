import { useEffect, useState } from 'react'
import { geoControllerFxRate } from '@cockpit/shared/api'
import { entryCurrencies } from './price-currency'

export interface EntryCurrency {
  /** The currencies on offer. */
  currencies: string[]
  /** The one amounts are typed in now. */
  code: string
  choose: (code: string) => void
  foreign: boolean
  /** Today's rate, in euros per one unit; null in euros, and until it is known. */
  rate: number | null
  rateFailed: boolean
}

/**
 * The currency a price is typed in: the euro, or the given foreign one. Held
 * above the price fields because the extras follow the booking's own.
 */
export function useEntryCurrency(foreignCurrency?: string): EntryCurrency {
  const currencies = entryCurrencies(foreignCurrency)
  const [chosen, choose] = useState('EUR')
  // A country change can take the chosen currency away: back to the euro.
  const code = currencies.includes(chosen) ? chosen : 'EUR'
  const foreign = code !== 'EUR'

  const [rate, setRate] = useState<number | null>(null)
  const [rateFailed, setRateFailed] = useState(false)
  useEffect(() => {
    setRate(null)
    setRateFailed(false)
    if (!foreign) return
    let cancelled = false
    geoControllerFxRate({ currency: code })
      .then((r) => !cancelled && setRate(Number(r.eurPerUnit)))
      .catch(() => !cancelled && setRateFailed(true))
    return () => {
      cancelled = true
    }
  }, [foreign, code])

  return { currencies, code, choose, foreign, rate, rateFailed }
}
