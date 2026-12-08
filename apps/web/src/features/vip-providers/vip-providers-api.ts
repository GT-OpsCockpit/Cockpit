import { useMutation, useQuery } from '@tanstack/react-query'
import { fetcher } from '@cockpit/shared/api'

/**
 * The VIP Meet & Greet providers endpoints. Written by hand rather than
 * generated, like the nameboard upload: three small calls, no reason to wait
 * for the next `api:generate` run.
 */
export interface VipProviderEntity {
  id: string
  name: string
  airportIata: string
  airportName: string | null
  city: string | null
  countryCode: string | null
  contactName: string | null
  email: string
  phone: string | null
  website: string | null
  services: string | null
  notes: string | null
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface VipProviderDto {
  name: string
  airportIata: string
  airportName?: string
  city?: string
  countryCode?: string
  contactName?: string
  email: string
  phone?: string
  website?: string
  services?: string
  notes?: string
  active?: boolean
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
    mutationFn: ({ id, data }: { id: string; data: Partial<VipProviderDto> }) =>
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
