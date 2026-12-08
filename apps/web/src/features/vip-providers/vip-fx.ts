import { useQuery } from '@tanstack/react-query'
import { geoControllerFxRate } from '@cockpit/shared/api'

/** Today's rate of a currency, in euros per one unit (the euro itself is 1). Undefined until known. */
export function useEurPerUnit(currency: string | undefined, enabled = true): number | undefined {
  const code = currency?.toUpperCase()
  const query = useQuery({
    queryKey: ['fx-rate', code],
    queryFn: async () => Number((await geoControllerFxRate({ currency: code })).eurPerUnit),
    enabled: enabled && !!code && code !== 'EUR',
    staleTime: 60 * 60 * 1000,
  })
  return code === 'EUR' ? 1 : query.data
}
