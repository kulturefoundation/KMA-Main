import React from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetClose,
} from "@/components/ui/sheet";
import { Button } from "../ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useThemeStore } from "../../stores/theme";
import useAuthStore from "../../stores/authStore";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuGroup,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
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
} from "lucide-react";

const PRIMARY_NAV = [
  { label: "Discover", href: "/" },
  { label: "Music", href: "/tracks" },
  { label: "Releases", href: "/albums" },
  { label: "Playlists", href: "/playlists" },
  { label: "Artists", href: "/artists" },
  { label: "Stories", href: "/stories" },
  { label: "Legacy", href: "/legacy" },
];

function isEditorialUser(user) {
  if (!user) return false;
  return Boolean(
    user.is_admin ||
      ["owner", "admin", "editor", "archivist"].includes(user.role)
  );
}

function TenantBrand() {
  const tenant = useAuthStore((state) => state.tenant);
  const appName = tenant?.name || window.ENV?.APP_NAME || "Kulture Media Africa";

  return (
    <span className="flex items-center gap-2.5">
      <img
        src={tenant?.logo_url || "/logo.png"}
        className="h-9 w-9 rounded-md bg-[#0a0a08] object-contain p-0.5 dark:bg-transparent dark:p-0"
        alt={`${appName} logo`}
      />
      <span className="hidden whitespace-nowrap font-serif text-base tracking-tight sm:inline xl:text-[17px]">
        {appName}
      </span>
    </span>
  );
}

function isLinkActive(pathname, href) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function AccountMenu({ currentUser, showCatalogueDesk, onSignOut }) {
  const displayLabel = currentUser?.username || currentUser?.email || "Account";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="relative h-9 w-9 rounded-full"
          aria-label="Account menu"
        >
          <Avatar className="h-8 w-8">
            <AvatarImage
              src={currentUser.avatar_url?.small}
              alt={displayLabel}
            />
            <AvatarFallback className="bg-[#0a0a08] text-xs text-[#faf8f3]">
              {displayLabel.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56" align="end" forceMount>
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1">
            <p className="text-sm font-medium leading-none">{displayLabel}</p>
            <p className="text-xs leading-none text-muted-foreground">
              {currentUser.email}
            </p>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link to="/artist-workspace">
              <Briefcase className="mr-2 h-4 w-4" />
              <span>Artist Workspace</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/library/likes">
              <Heart className="mr-2 h-4 w-4" />
              <span>Liked Tracks</span>
            </Link>
          </DropdownMenuItem>
          {showCatalogueDesk && (
            <DropdownMenuItem asChild>
              <Link to="/admin">
                <ShieldCheck className="mr-2 h-4 w-4 text-[#9a7938]" />
                <span>Catalogue Desk</span>
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem asChild>
            <Link to="/artists/apply">
              <User className="mr-2 h-4 w-4" />
              <span>Apply as an Artist</span>
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onSignOut} className="text-red-600">
          <LogOut className="mr-2 h-4 w-4" />
          <span>Sign out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function UserMenu() {
  const { isDarkMode, toggleDarkMode } = useThemeStore();
  const { currentUser, loading: authLoading, signOut } = useAuthStore();
  const location = useLocation();
  const showCatalogueDesk = isEditorialUser(currentUser);

  const handleSignOut = async () => {
    await signOut();
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#d9d3c6] bg-[#faf8f3]/95 text-[#0a0a08] backdrop-blur supports-[backdrop-filter]:bg-[#faf8f3]/90 dark:border-zinc-800 dark:bg-[#0a0a08]/95 dark:text-[#faf8f3]">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-4 xl:gap-5">
          <Link to="/" className="shrink-0 whitespace-nowrap focus:outline-none">
            <TenantBrand />
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-0.5 xl:flex"
          >
            {PRIMARY_NAV.map((item) => {
              const active = isLinkActive(location.pathname, item.href);
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className={`whitespace-nowrap px-2 py-2 text-[11px] font-medium uppercase tracking-[0.11em] transition-colors ${
                    active
                      ? "text-[#9a7938] dark:text-[#e2c683]"
                      : "text-[#4f4b43] hover:text-[#0a0a08] dark:text-zinc-300 dark:hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Link
            to="/admin"
            className={`hidden shrink-0 whitespace-nowrap items-center gap-1.5 border px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.11em] transition-colors sm:inline-flex ${
              isLinkActive(location.pathname, "/admin")
                ? "border-[#9a7938] bg-[#9a7938] text-[#0a0a08] dark:border-[#c9a962] dark:bg-[#c9a962] dark:text-[#0a0a08]"
                : "border-[#9a7938]/70 text-[#7d6028] hover:bg-[#9a7938] hover:text-[#0a0a08] dark:border-[#c9a962]/70 dark:text-[#e2c683] dark:hover:bg-[#c9a962] dark:hover:text-[#0a0a08]"
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>Catalogue Desk</span>
          </Link>

          <Link
            to="/search"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#4f4b43] transition-colors hover:bg-[#e8e2d6]/60 hover:text-[#0a0a08] dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
            aria-label="Search"
          >
            <Search className="h-4 w-4" />
          </Link>

          <Button
            variant="ghost"
            size="icon"
            onClick={toggleDarkMode}
            className="h-9 w-9 shrink-0 rounded-full"
            aria-label="Toggle color theme"
          >
            {isDarkMode ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </Button>

          <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
            {currentUser ? (
              <AccountMenu
                currentUser={currentUser}
                showCatalogueDesk={showCatalogueDesk}
                onSignOut={handleSignOut}
              />
            ) : !authLoading ? (
              <>
                <Link
                  to="/users/sign_in"
                  className="whitespace-nowrap px-2.5 py-2 text-[11px] font-medium uppercase tracking-[0.11em] text-[#4f4b43] hover:text-[#0a0a08] dark:text-zinc-300 dark:hover:text-white"
                >
                  Sign in
                </Link>
                <Link
                  to="/users/sign_up"
                  className="whitespace-nowrap bg-[#0a0a08] px-3.5 py-2 text-[11px] font-medium uppercase tracking-[0.11em] text-[#faf8f3] transition hover:bg-[#2a2822] dark:bg-[#faf8f3] dark:text-[#0a0a08]"
                >
                  Register
                </Link>
              </>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1 xl:hidden">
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
                <Button variant="ghost" size="icon" aria-label="Open menu">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-[300px] bg-[#faf8f3] text-[#0a0a08] dark:bg-[#0a0a08] dark:text-[#faf8f3]">
                <SheetHeader className="border-b border-[#d9d3c6] pb-4 dark:border-zinc-800">
                  <SheetTitle className="text-left font-serif text-xl">
                    Kulture Media Africa
                  </SheetTitle>
                </SheetHeader>
                <nav aria-label="Mobile" className="mt-6 flex flex-col gap-1">
                  {PRIMARY_NAV.map((item) => (
                    <SheetClose asChild key={item.href}>
                      <Link
                        to={item.href}
                        className={`px-3 py-2.5 text-sm font-medium uppercase tracking-[0.14em] ${
                          isLinkActive(location.pathname, item.href)
                            ? "text-[#9a7938]"
                            : "text-[#4f4b43] dark:text-zinc-300"
                        }`}
                      >
                        {item.label}
                      </Link>
                    </SheetClose>
                  ))}
                  <SheetClose asChild>
                    <Link
                      to="/artists/apply"
                      className="px-3 py-2.5 text-sm font-medium uppercase tracking-[0.14em] text-[#4f4b43] dark:text-zinc-300"
                    >
                      Apply as an Artist
                    </Link>
                  </SheetClose>
                  <SheetClose asChild>
                    <Link
                      to="/about"
                      className="px-3 py-2.5 text-sm font-medium uppercase tracking-[0.14em] text-[#4f4b43] dark:text-zinc-300"
                    >
                      About
                    </Link>
                  </SheetClose>
                  <SheetClose asChild>
                    <Link
                      to="/admin"
                      className="mt-2 inline-flex items-center gap-2 border border-[#9a7938]/60 px-3 py-2.5 text-sm font-medium uppercase tracking-[0.14em] text-[#9a7938]"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      Catalogue Desk
                    </Link>
                  </SheetClose>
                </nav>
                {!currentUser && !authLoading && (
                  <div className="mt-8 flex flex-col gap-2 border-t border-[#d9d3c6] pt-6 dark:border-zinc-800">
                    <SheetClose asChild>
                      <Link
                        to="/users/sign_in"
                        className="border border-[#d9d3c6] px-4 py-2.5 text-center text-xs font-medium uppercase tracking-[0.14em]"
                      >
                        Sign in
                      </Link>
                    </SheetClose>
                    <SheetClose asChild>
                      <Link
                        to="/users/sign_up"
                        className="bg-[#0a0a08] px-4 py-2.5 text-center text-xs font-medium uppercase tracking-[0.14em] text-[#faf8f3]"
                      >
                        Register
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
  );
}
