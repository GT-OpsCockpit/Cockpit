import { useMutation, useQuery } from '@tanstack/react-query'
import { fetcher } from '@cockpit/shared/api'

/**
 * The VIP Meet & Greet providers endpoints. Written by hand rather than
 * generated, like the nameboard upload: a few small calls, no reason to wait
 * for the next `api:generate` run.
 */
export interface VipProviderDto {
  name: string
  email: string
  phone: string
  countryCode: string
  airports: string[]
  baseRate: number
  paxIncluded: number
  luggageIncluded: number
  extraPaxRate: number
  extraLuggageRate: number
  markUpPercent: number
}

export interface VipProviderEntity extends VipProviderDto {
  id: string
  createdAt: string
  updatedAt: string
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

export function useVipProvidersList(params?: VipProvidersListParams) {
  return useQuery({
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
