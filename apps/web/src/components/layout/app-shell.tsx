import { Fragment, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { LogOut, Menu, X } from 'lucide-react'
import cockpitPhoto from '@cockpit/shared/brand/cockpit-photo.jpg'
import { useAuthControllerLogout, useAuthControllerMe } from '@cockpit/shared/api'
import { queryClient } from '@/lib/query-client'
import { cn } from '@/lib/utils'
import { BrandLogo } from '@/components/brand-logo'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Separator } from '@/components/ui/separator'
import { LiveClock } from './live-clock'
import { NAV_ITEMS } from './nav-items'

function initials(firstName: string, lastName: string): string {
  return `${firstName[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase()
}

export function AppShell() {
  const navigate = useNavigate()
  // Already warmed by the route loader (requireAuth) — this reads the cache, no extra request.
  const { data: me } = useAuthControllerMe()
  const logout = useAuthControllerLogout()
  const navRef = useRef<HTMLElement>(null)
  // The menu of a phone or a tablet: a drawer opened by the burger button.
  const [menuOpen, setMenuOpen] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => setMenuOpen(false), [pathname])
  useEffect(() => {
    if (!menuOpen) return
    const close = (event: globalThis.KeyboardEvent) => event.key === 'Escape' && setMenuOpen(false)
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [menuOpen])

  // Every section fits (e2e/header-menu.spec.ts): icon over label from `xl`,
  // icon beside label from 100rem. Scrolling remains as a safety net, for a
  // long user name or an enlarged text; its bar is styled because
  // the native macOS one is laid over the names, where a styled one gets its
  // own line under them. A plain vertical mouse-wheel scroll doesn't move a horizontally-scrolling container by default, so translate
  // it here; a native (non-passive) listener is required to preventDefault the
  // page's own vertical scroll while the pointer is over the nav.
  useEffect(() => {
    const el = navRef.current
    if (!el) return
    const handleWheel = (event: WheelEvent) => {
      if (event.deltaY === 0 || el.scrollWidth <= el.clientWidth) return
      el.scrollLeft += event.deltaY
      event.preventDefault()
    }
    el.addEventListener('wheel', handleWheel, { passive: false })
    return () => el.removeEventListener('wheel', handleWheel)
  }, [])

  const handleNavKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const el = navRef.current
    if (!el) return
    if (event.key === 'ArrowRight') {
      el.scrollBy({ left: 120, behavior: 'smooth' })
      event.preventDefault()
    } else if (event.key === 'ArrowLeft') {
      el.scrollBy({ left: -120, behavior: 'smooth' })
      event.preventDefault()
    } else if (event.key === 'Home') {
      el.scrollTo({ left: 0, behavior: 'smooth' })
      event.preventDefault()
    } else if (event.key === 'End') {
      el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' })
      event.preventDefault()
    }
  }

  const handleLogout = async () => {
    await logout.mutateAsync()
    queryClient.clear()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-muted/20">
      <header className="border-border bg-card sticky top-0 z-10 border-b">
        <div className="flex h-14 items-center md:h-20">
          <div className="mx-auto flex w-full max-w-[1800px] items-center justify-between gap-2 px-2 md:gap-4 md:px-4">
            <div className="flex min-w-0 items-center gap-2 md:gap-3 min-[100rem]:gap-6">
              <Button
                variant="ghost"
                size="icon"
                className="shrink-0 xl:hidden"
                aria-label="Open the menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(true)}
              >
                <Menu className="size-6" />
              </Button>
              <span className="flex shrink-0 items-center gap-2">
                <img
                  src={cockpitPhoto}
                  alt=""
                  className="hidden size-[46px] rounded object-cover md:block"
                />
                <BrandLogo size="bar" />
              </span>

              <nav
                ref={navRef}
                tabIndex={0}
                onKeyDown={handleNavKeyDown}
                className={cn(
                  'hidden items-center overflow-x-auto py-1 text-[11px] font-medium outline-none xl:flex min-[100rem]:text-sm focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  '[&::-webkit-scrollbar]:h-[5px] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-muted-foreground/40',
                )}
              >
                {NAV_ITEMS.map((item, index) => (
                  <Fragment key={item.to}>
                    {index > 0 && (
                      <Separator
                        orientation="vertical"
                        className="mx-1 hidden shrink-0 data-[orientation=vertical]:h-4 min-[100rem]:block"
                      />
                    )}
                    <NavLink
                      to={item.to}
                      className={({ isActive }) =>
                        cn(
                          'text-muted-foreground flex shrink-0 flex-col items-center gap-1 rounded-md px-1.5 py-1.5 whitespace-nowrap transition-colors',
                          'min-[100rem]:flex-row min-[100rem]:gap-1.5 min-[100rem]:px-2',
                          'hover:bg-accent hover:text-accent-foreground',
                          isActive && 'nav-link-active',
                        )
                      }
                    >
                      <item.icon className="size-4" />
                      {item.label}
                    </NavLink>
                  </Fragment>
                ))}
              </nav>
            </div>

            <div className="flex shrink-0 flex-col items-end">
              {me && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="-mr-2 gap-2 px-2 max-md:h-7">
                      <Avatar className="size-7">
                        <AvatarFallback className="text-xs">
                          {initials(me.firstName, me.lastName)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="hidden sm:inline">
                        {me.firstName} {me.lastName}
                      </span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuLabel className="font-normal">
                      <div className="flex flex-col">
                        <span className="font-medium">{me.email}</span>
                        <span className="text-muted-foreground text-xs">{me.role}</span>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={handleLogout}>
                      <LogOut />
                      Log out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <LiveClock />
            </div>
          </div>
        </div>
      </header>
      {/* The menu of a phone or a tablet. */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 xl:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label="Close the menu"
            onClick={() => setMenuOpen(false)}
          />
          <nav className="bg-card absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col gap-1 overflow-y-auto p-3 shadow-xl">
            <div className="mb-2 flex items-center justify-between">
              <BrandLogo size="bar" />
              <Button variant="ghost" size="icon" aria-label="Close the menu" onClick={() => setMenuOpen(false)}>
                <X className="size-5" />
              </Button>
            </div>
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'text-muted-foreground flex min-h-11 items-center gap-3 rounded-md px-3 text-base font-medium transition-colors',
                    'active:bg-accent',
                    isActive && 'nav-link-active',
                  )
                }
              >
                <item.icon className="size-5" />
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      )}
      <main className="mx-auto max-w-[1800px] px-2 py-4 md:px-4 md:py-6">
        <Outlet />
      </main>
    </div>
  )
}
