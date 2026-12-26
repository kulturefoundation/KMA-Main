import React from "react"
import { Link, useLocation } from "react-router-dom"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetClose,
} from "@/components/ui/sheet"
import { Button } from "../ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { useThemeStore } from "../../stores/theme"
import useAuthStore from "../../stores/authStore"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuGroup,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu"
import {
  User,
  LogOut,
  Sun,
  Moon,
  Search,
  Menu,
  Heart,
  ShieldCheck,
  Briefcase,
} from "lucide-react"

const PRIMARY_NAV = [
  { label: "Home", href: "/" },
  { label: "Explore", href: "/tracks" },
  { label: "Artists", href: "/artists" },
  { label: "Stories", href: "/stories" },
  { label: "Legacy", href: "/legacy" },
]

const SECONDARY_NAV = [
  { label: "Releases", href: "/albums" },
  { label: "Playlists", href: "/playlists" },
  { label: "About", href: "/about" },
  { label: "Apply as an Artist", href: "/artists/apply" },
]

function isEditorialUser(user) {
  if (!user) return false
  return Boolean(
    user.is_admin ||
      ["owner", "admin", "editor", "archivist"].includes(user.role)
  )
}

function BrandWordmark() {
  const tenant = useAuthStore((state) => state.tenant)
  const isCustomTenant = tenant && !tenant.central && tenant.name

  return (
    <span className="flex items-center gap-3">
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--kma-line-strong)] bg-[#090908] p-0.5">
        <img
          src={tenant?.logo_url || "/logo.png"}
          className="h-full w-full object-contain"
          alt="KMA Heritage Sounds"
        />
      </span>
      <span className="flex flex-col leading-none">
        <span className="whitespace-nowrap font-serif text-[19px] font-medium tracking-[0.01em] text-[var(--kma-ink)] sm:text-[20px]">
          {isCustomTenant ? tenant.name : "KMA Heritage Sounds"}
        </span>
        {!isCustomTenant && (
          <span className="hidden text-[9px] font-medium uppercase tracking-[0.22em] text-[var(--kma-brass)] sm:mt-0.5 sm:block">
            Kulture Media Africa
          </span>
        )}
      </span>
    </span>
  )
}

function isLinkActive(pathname, href) {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}

function AccountMenu({ currentUser, showCatalogueDesk, onSignOut }) {
  const displayLabel = currentUser?.username || currentUser?.email || "Account"
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="relative h-9 w-9 rounded-full p-0 hover:bg-[var(--kma-surface-raised)]"
          aria-label="Account menu"
        >
          <Avatar className="h-8 w-8 border border-[var(--kma-line-strong)]">
            <AvatarImage
              src={currentUser.avatar_url?.small}
              alt={displayLabel}
            />
            <AvatarFallback className="bg-[var(--kma-brass-soft)] text-xs font-medium text-[var(--kma-brass)]">
              {displayLabel.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="w-60 border-[var(--kma-line-strong)] bg-[var(--kma-surface-raised)] text-[var(--kma-ink)]"
        align="end"
        forceMount
      >
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1">
            <p className="text-sm font-medium leading-none">{displayLabel}</p>
            <p className="truncate text-xs leading-none text-[var(--kma-ink-muted)]">
              {currentUser.email}
            </p>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="bg-[var(--kma-line)]" />
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link to="/library/likes" className="cursor-pointer">
              <Heart className="mr-2 h-4 w-4 text-[var(--kma-brass)]" />
              <span>Liked Tracks</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/artist-workspace" className="cursor-pointer">
              <Briefcase className="mr-2 h-4 w-4" />
              <span>Artist Workspace</span>
            </Link>
          </DropdownMenuItem>
          {showCatalogueDesk && (
            <DropdownMenuItem asChild>
              <Link to="/admin" className="cursor-pointer">
                <ShieldCheck className="mr-2 h-4 w-4 text-[var(--kma-brass)]" />
                <span>Catalogue Desk</span>
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem asChild>
            <Link to="/artists/apply" className="cursor-pointer">
              <User className="mr-2 h-4 w-4" />
              <span>Apply as an Artist</span>
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="bg-[var(--kma-line)]" />
        <DropdownMenuItem
          onClick={onSignOut}
          className="cursor-pointer text-rose-500 focus:text-rose-500"
        >
          <LogOut className="mr-2 h-4 w-4" />
          <span>Sign out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export default function UserMenu() {
  const { isDarkMode, toggleDarkMode } = useThemeStore()
  const { currentUser, loading: authLoading, signOut } = useAuthStore()
  const location = useLocation()
  const showCatalogueDesk = isEditorialUser(currentUser)

  const handleSignOut = async () => {
    await signOut()
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--kma-line)] bg-[var(--kma-overlay)] text-[var(--kma-ink)] backdrop-blur-xl supports-[backdrop-filter]:bg-[var(--kma-overlay)] transition-colors duration-300">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Left: Brand */}
        <Link
          to="/"
          className="shrink-0 whitespace-nowrap focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--kma-brass)]"
        >
          <BrandWordmark />
        </Link>

        {/* Center: Clean 5-item primary navigation */}
        <nav
          aria-label="Primary"
          className="hidden items-center gap-7 lg:flex"
        >
          {PRIMARY_NAV.map((item) => {
            const active = isLinkActive(location.pathname, item.href)
            return (
              <Link
                key={item.href}
                to={item.href}
                data-active={active ? "true" : "false"}
                className={`kma-nav-link whitespace-nowrap text-[12px] font-medium uppercase tracking-[0.14em] ${
                  active
                    ? "text-[var(--kma-brass)]"
                    : "text-[var(--kma-ink-secondary)] hover:text-[var(--kma-ink)]"
                }`}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>

        {/* Right: Minimal controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <Link
            to="/search"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--kma-ink-secondary)] transition-colors hover:bg-[var(--kma-surface-raised)] hover:text-[var(--kma-ink)]"
            aria-label="Search music and artists"
          >
            <Search className="h-[17px] w-[17px]" strokeWidth={1.75} />
          </Link>

          <Button
            variant="ghost"
            size="icon"
            onClick={toggleDarkMode}
            className="h-9 w-9 shrink-0 rounded-full text-[var(--kma-ink-secondary)] hover:bg-[var(--kma-surface-raised)] hover:text-[var(--kma-ink)]"
            aria-label={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
          >
            {isDarkMode ? (
              <Sun className="h-[17px] w-[17px]" strokeWidth={1.75} />
            ) : (
              <Moon className="h-[17px] w-[17px]" strokeWidth={1.75} />
            )}
          </Button>

          <div className="hidden shrink-0 items-center gap-2 sm:flex">
            {currentUser ? (
              <AccountMenu
                currentUser={currentUser}
                showCatalogueDesk={showCatalogueDesk}
                onSignOut={handleSignOut}
              />
            ) : !authLoading ? (
              <Link
                to="/users/sign_in"
                className="whitespace-nowrap border border-[var(--kma-line-strong)] px-4 py-2 text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--kma-ink)] transition-colors hover:border-[var(--kma-brass)] hover:text-[var(--kma-brass)]"
              >
                Sign in
              </Link>
            ) : null}
          </div>

          {/* Mobile Drawer Trigger */}
          <div className="flex shrink-0 items-center gap-1 lg:hidden">
            {currentUser && (
              <div className="sm:hidden">
                <AccountMenu
                  currentUser={currentUser}
                  showCatalogueDesk={showCatalogueDesk}
                  onSignOut={handleSignOut}
                />
              </div>
            )}
            <Sheet>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 rounded-full text-[var(--kma-ink)] hover:bg-[var(--kma-surface-raised)]"
                  aria-label="Open navigation menu"
                >
                  <Menu className="h-5 w-5" strokeWidth={1.6} />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="right"
                className="w-[308px] border-l border-[var(--kma-line)] bg-[var(--kma-canvas)] text-[var(--kma-ink)]"
              >
                <SheetHeader className="border-b border-[var(--kma-line)] pb-5 text-left">
                  <SheetTitle className="font-serif text-2xl font-normal text-[var(--kma-ink)]">
                    KMA Heritage Sounds
                  </SheetTitle>
                  <p className="text-[10px] uppercase tracking-[0.22em] text-[var(--kma-brass)]">
                    Every Play Shapes History
                  </p>
                </SheetHeader>

                <nav aria-label="Mobile Primary" className="mt-6 flex flex-col gap-1">
                  {PRIMARY_NAV.map((item) => {
                    const active = isLinkActive(location.pathname, item.href)
                    return (
                      <SheetClose asChild key={item.href}>
                        <Link
                          to={item.href}
                          className={`flex items-center justify-between border-b border-[var(--kma-line)]/60 py-3 font-serif text-2xl font-normal transition-colors ${
                            active
                              ? "text-[var(--kma-brass)]"
                              : "text-[var(--kma-ink)] hover:text-[var(--kma-brass)]"
                          }`}
                        >
                          <span>{item.label}</span>
                        </Link>
                      </SheetClose>
                    )
                  })}
                </nav>

                <nav aria-label="Mobile Secondary" className="mt-6 flex flex-col gap-2.5">
                  {SECONDARY_NAV.map((item) => (
                    <SheetClose asChild key={item.href}>
                      <Link
                        to={item.href}
                        className="text-xs font-medium uppercase tracking-[0.16em] text-[var(--kma-ink-secondary)] transition-colors hover:text-[var(--kma-ink)]"
                      >
                        {item.label}
                      </Link>
                    </SheetClose>
                  ))}
                  {showCatalogueDesk && (
                    <SheetClose asChild>
                      <Link
                        to="/admin"
                        className="mt-2 inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-[var(--kma-brass)]"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        Catalogue Desk
                      </Link>
                    </SheetClose>
                  )}
                </nav>

                {!currentUser && !authLoading && (
                  <div className="mt-8 flex flex-col gap-2.5 border-t border-[var(--kma-line)] pt-6">
                    <SheetClose asChild>
                      <Link
                        to="/users/sign_in"
                        className="bg-[var(--kma-brass)] px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--kma-brass-ink)]"
                      >
                        Sign in
                      </Link>
                    </SheetClose>
                    <SheetClose asChild>
                      <Link
                        to="/users/sign_up"
                        className="border border-[var(--kma-line-strong)] px-4 py-3 text-center text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--kma-ink)]"
                      >
                        Create account
                      </Link>
                    </SheetClose>
                  </div>
                )}
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>
    </header>
  )
}
