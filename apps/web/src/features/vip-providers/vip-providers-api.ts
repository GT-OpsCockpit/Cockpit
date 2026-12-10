import { useMutation, useQuery } from '@tanstack/react-query'
import { fetcher } from '@cockpit/shared/api'

/**
 * The VIP Meet & Greet providers endpoints. Written by hand rather than
 * generated, like the nameboard upload: a few small calls, no reason to wait
 * for the next `api:generate` run.
 */
/** One airport a provider serves, with its rate grid (net of VAT) and mark-up. */
export interface VipProviderRateDto {
  airportIata: string
  baseRate: number
  paxIncluded: number
  luggageIncluded: number
  extraPaxRate: number
  extraLuggageRate: number
  markUpPercent: number
  /** The departures (service ending at the airport) cost the same as the arrivals above. */
  sameForDepartures: boolean
  /** The departures' own grid — only when `sameForDepartures` is false. */
  departureBaseRate?: number | null
  departurePaxIncluded?: number | null
  departureLuggageIncluded?: number | null
  departureExtraPaxRate?: number | null
  departureExtraLuggageRate?: number | null
  departureMarkUpPercent?: number | null
}

export interface VipProviderDto {
  name: string
  countryCode: string
  email: string
  phone: string
  /** Rates quoted incl. VAT (TTC) — only for a provider in France. */
  pricesIncludeVat: boolean
  rates: VipProviderRateDto[]
}

export interface VipProviderEntity extends VipProviderDto {
  id: string
  createdAt: string
  updatedAt: string
}

export interface VipAirport {
  iata: string
  name: string
}

export interface VipProvidersListParams {
  search?: string
  airportIata?: string
  countryCode?: string
}

const BASE = '/api/vip-providers'

/** Matches every filtered variant of the list — what a write invalidates. */
export const vipProvidersListQueryKeyPrefix = [BASE] as const

function listUrl(params?: VipProvidersListParams): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value) query.append(key, value)
  }
  const text = query.toString()
  return text ? `${BASE}?${text}` : BASE
}

export function useVipProvidersList(params?: VipProvidersListParams, options?: { enabled?: boolean }) {
  return useQuery({
    enabled: options?.enabled ?? true,
    queryKey: [BASE, params ?? {}],
    queryFn: ({ signal }) => fetcher<VipProviderEntity[]>(listUrl(params), { method: 'GET', signal }),
  })
}

export function useVipProviderCreate() {
  return useMutation({
    mutationFn: (data: VipProviderDto) =>
      fetcher<VipProviderEntity>(BASE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
  })
}

export function useVipProviderUpdate() {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: VipProviderDto }) =>
      fetcher<VipProviderEntity>(`${BASE}/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
  })
}

export function useVipProviderDelete() {
  return useMutation({
    mutationFn: ({ id }: { id: string }) => fetcher<{ ok: boolean }>(`${BASE}/${id}`, { method: 'DELETE' }),
  })
}

/** The airports the form offers. A code outside the list can still be typed. */
export function useVipAirports() {
  return useQuery({
    queryKey: [BASE, 'airports'],
    queryFn: ({ signal }) => fetcher<VipAirport[]>(`${BASE}/airports`, { method: 'GET', signal }),
    staleTime: Infinity,
  })
}
