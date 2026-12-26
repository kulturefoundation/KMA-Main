import React, { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import useAuthStore from '@/stores/authStore'
import useAudioStore from '@/stores/audioStore'
import CartSignInDialog from './cart/CartSignInDialog'
import { useActionCable } from '../hooks/useActionCable'
import UserMenu from './shared/UserMenu'
import AudioPlayer from './audio_player'
import Home from './home/Index'
import { Toaster } from "@/components/ui/toaster"
import { useToast } from '@/hooks/use-toast'
import AppMusicLibraryLayout from "./shared/AppMusicLibraryLayout"
import TenantThemeProvider from "./tenants/TenantThemeProvider"
import { Footer, ScrollRestoration, LoadingSpinner } from '@/components/shared'
import { useLocaleStore } from "@/stores/locales"
import { cn } from "@/lib/utils"
import { rememberSignInReturnPath } from '@/lib/sign-in-return-path'

const SalesProductShow = lazy(() => import('./sales/ProductShow'))
const PagesTable = lazy(() => import('./pages/PagesTable'))
const PagesEditor = lazy(() => import('./pages/PagesEditor'))
const PagesShow = lazy(() => import('./pages/PagesShow'))
const EmailTemplateEditor = lazy(() => import('./email-templates/EmailTemplateEditor'))
const NewsletterPage = lazy(() => import('./newsletter/NewsletterPage'))
const ArticlesIndex = lazy(() => import('./articles/Index'))
const ArticleShow = lazy(() => import('./articles/Show'))
const Login = lazy(() => import('./auth/Login'))
const Register = lazy(() => import('./auth/Register'))
const ForgotPassword = lazy(() => import('./auth/ForgotPassword'))
const EditPassword = lazy(() => import('./auth/EditPassword'))
const AcceptInvitation = lazy(() => import('./users/AcceptInvitation'))
const TrackShow = lazy(() => import('./tracks/Show'))
const TrackMastering = lazy(() => import('./tracks/TrackMastering'))
const TracksIndex = lazy(() => import('./tracks/Index'))
const PlaylistsIndex = lazy(() => import('./playlists/Index'))
const PlaylistShow = lazy(() => import('./playlists/Show'))
const UserShow = lazy(() => import('./users/Show'))
const UserTracks = lazy(() => import('./users/Tracks'))
const EventShow = lazy(() => import('./events/Show'))
const EventsIndex = lazy(() => import('./events/Index'))
const EventAdmission = lazy(() => import('./events/EventAdmission'))
const EventTicketShow = lazy(() => import('./event_tickets/EventTicketShow'))
const UserPlaylists = lazy(() => import('./users/Playlists'))
const UserArticles = lazy(() => import('./users/Articles'))
const UserReposts = lazy(() => import('./users/Reposts'))
const UserArtists = lazy(() => import('./users/Artists'))
const ArtistsIndex = lazy(() => import('./artists/Index'))
const KmaArtistCatalogueIndex = lazy(() => import('./kma/KmaArtistCatalogueIndex'))
const KmaArtistCatalogueShow = lazy(() => import('./kma/KmaArtistCatalogueShow'))
const KmaArtistApplicationForm = lazy(() => import('./kma/KmaArtistApplicationForm'))
const KmaArtistWorkspace = lazy(() => import('./kma/KmaArtistWorkspace'))
const KmaEditorialAdmin = lazy(() => import('./kma/KmaEditorialAdmin'))
const KmaLegacyIndex = lazy(() => import('./kma/KmaLegacyIndex'))
const KmaStoriesIndex = lazy(() => import('./kma/KmaStoriesIndex'))
const KmaStoryShow = lazy(() => import('./kma/KmaStoryShow'))
const KmaAboutPage = lazy(() => import('./kma/KmaAboutPage'))
const AccountConnectionForm = lazy(() => import('./artists/AccountConnectionForm'))
const UserAlbums = lazy(() => import('./users/Albums'))
const UserInsights = lazy(() => import('./users/Insights'))
const UserAbout = lazy(() => import('./users/About'))
const PodcastLayout = lazy(() => import('./podcasts/Layout'))
const PodcastsIndex = lazy(() => import('./podcasts/Index'))
const PodcastShow = lazy(() => import('./podcasts/Show'))
const UserHome = lazy(() => import('./users/Home'))
const UserProducts = lazy(() => import('./users/Products'))
const ProductShow = lazy(() => import('./products/ProductShow'))
const UserLinks = lazy(() => import('./users/Links'))
const MyArticles = lazy(() => import('./articles/MyArticles'))
const MyEvents = lazy(() => import('./events/MyEvents'))
const EditArticle = lazy(() => import('./articles/EditArticle'))
const PressKitPage = lazy(() => import('./press_kit/PressKitPage'))
const EventEdit = lazy(() => import('./events/EventEdit'))
const EventSiteEditor = lazy(() => import('./events/EventSiteEditor'))
const EventSitePreview = lazy(() => import('./events/EventSitePreview'))
const Overview = lazy(() => import('./events/sections/Overview'))
const Schedule = lazy(() => import('./events/sections/Schedule'))
const Teams = lazy(() => import('./events/sections/Teams'))
const Tickets = lazy(() => import('./events/sections/Tickets'))
const Site = lazy(() => import('./events/sections/Site'))
const EventLists = lazy(() => import('./events/sections/EventLists'))
const Streaming = lazy(() => import('./events/sections/Streaming'))
const Attendees = lazy(() => import('./events/sections/Attendees'))
const Recordings = lazy(() => import('./events/sections/Recordings'))
const Reports = lazy(() => import('./events/sections/Reports'))
const Settings = lazy(() => import('./events/sections/Settings'))
const MySales = lazy(() => import('./sales/MySales'))
const MyPurchases = lazy(() => import('./purchases/MyPurchases'))
const MySettings = lazy(() => import('./users/MySettings'))
const SearchView = lazy(() => import('./search/SearchView'))
const ProfileForm = lazy(() => import('./users/settings/ProfileForm'))
const EmailSettings = lazy(() => import('./users/settings/EmailSettings'))
const NotificationSettings = lazy(() => import('./users/settings/NotificationSettings'))
const SocialLinksSettings = lazy(() => import('./users/settings/SocialLinksSettings'))
const PodcastSettings = lazy(() => import('./users/settings/PodcastSettings'))
const IntegrationsSettings = lazy(() => import('./users/settings/IntegrationsSettings'))
const StripeSettings = lazy(() => import('./users/settings/StripeSettings'))
const TransbankSettings = lazy(() => import('./users/settings/TransbankSettings'))
const InvitationsSettings = lazy(() => import('./users/settings/InvitationsSettings'))
const SecuritySettings = lazy(() => import('./users/settings/SecuritySettings'))
const RadioSettings = lazy(() => import('./users/settings/RadioSettings'))
const RadioPage = lazy(() => import('./users/RadioPage'))
const ReleasesList = lazy(() => import('./releases/ReleasesList'))
const ReleaseForm = lazy(() => import('./releases/ReleaseForm'))
const ReleaseEditor = lazy(() => import('./releases/ReleaseEditor'))
const ReleasePreview = lazy(() => import('./releases/ReleasePreview'))
const ReleasePagesPreview = lazy(() => import('./page-preview/[id]/page'))
const AlbumPagesShow = lazy(() => import('./albums/AlbumPagesShow'))
const AlbumsIndex = lazy(() => import('./albums/Index'))
const StoreIndex = lazy(() => import('./store/Index'))
const ProductNew = lazy(() => import('./products/New'))
const ProductEdit = lazy(() => import('./products/Edit'))
const StripeSellerSetupDialog = lazy(() => import('./products/shared/StripeSellerSetupDialog'))
const GearForm = lazy(() => import('./products/gear/Form'))
const MusicForm = lazy(() => import('./products/music/Form'))
const MerchForm = lazy(() => import('./products/merch/Form'))
const AccessoryForm = lazy(() => import('./products/accessory/Form'))
const ServiceForm = lazy(() => import('./products/service/Form'))
const ServiceBookings = lazy(() => import('./ServiceBookings').then((m) => ({ default: m.ServiceBookings })))
const ServiceBookingDetail = lazy(() => import('./ServiceBookings/ServiceBookingDetail').then((m) => ({ default: m.ServiceBookingDetail })))
const ServiceBookingProposals = lazy(() => import('./ServiceBookingProposals').then((m) => ({ default: m.ServiceBookingProposals })))
const ServiceBookingProposalDetail = lazy(() => import('./ServiceBookingProposals/ServiceBookingProposalDetail').then((m) => ({ default: m.ServiceBookingProposalDetail })))
const NewTrack = lazy(() => import('./tracks/NewTrack'))
const CategoryView = lazy(() => import('./store/CategoryView'))
const InterestAlertDemo = lazy(() => import('./shared/alerts').then((m) => ({ default: m.InterestAlertDemo })))
const CheckoutSuccess = lazy(() => import('./checkout/CheckoutSuccess'))
const CheckoutFailure = lazy(() => import('./checkout/CheckoutFailure'))
const EventCheckoutSuccess = lazy(() => import('./checkout/EventCheckoutSuccess'))
const ConversationsIndex = lazy(() => import('./messaging/ConversationsIndex'))
const NewConversation = lazy(() => import('./messaging/NewConversation'))
const CoursesAdminPage = lazy(() => import('./courses/CoursesAdminPage'))
const CoursesIndex = lazy(() => import('./courses/index'))
const CourseShow = lazy(() => import('./courses/show'))
const CourseForm = lazy(() => import('./courses/form'))
const LessonShow = lazy(() => import('./courses/lessonShow'))
const SpinningVideo = lazy(() => import('./spinning-video'))
const LikedTracks = lazy(() => import('./library/LikedTracks'))
const AdminLayout = lazy(() => import('./admin/AdminLayout'))
const AdminDashboardPage = lazy(() => import('./admin/AdminDashboardPage'))
const AdminEventSalesPage = lazy(() => import('./admin/AdminEventSalesPage'))
const AdminBookingsPage = lazy(() => import('./admin/AdminBookingsPage'))
const AdminListeningPage = lazy(() => import('./admin/AdminListeningPage'))
const AdminResourceListPage = lazy(() => import('./admin/AdminResourceListPage'))
const AdminResourceFormPage = lazy(() => import('./admin/AdminResourceFormPage'))
const AdminTrackShowPage = lazy(() => import('./admin/AdminTrackShowPage'))
const TenantOnboarding = lazy(() => import('./tenants/TenantOnboarding'))
const TenantDashboard = lazy(() => import('./tenants/TenantDashboard'))
const TenantSettings = lazy(() => import('./tenants/TenantSettings'))
const TenantBilling = lazy(() => import('./tenants/TenantBilling'))
const TenantInactive = lazy(() => import('./tenants/TenantInactive'))

function RequireAuth({ children }) {
  const { currentUser, loading: currentUserLoading } = useAuthStore()
  const location = useLocation()

  if (currentUserLoading) {
    return <LoadingSpinner />
  }

  if (!currentUser && !currentUserLoading) {
    return <Navigate to="/users/sign_in" state={{ from: location }} replace />
  }

  return children
}

function RequireNewsletterAccess({ children }) {
  const { currentUser, loading: currentUserLoading } = useAuthStore()
  const location = useLocation()

  if (currentUserLoading) {
    return <LoadingSpinner />
  }

  if (!currentUser) {
    return <Navigate to="/users/sign_in" state={{ from: location }} replace />
  }

  if (!currentUser.can_send_newsletter) {
    return <Navigate to="/" replace />
  }

  return children
}

function RequireMasteringAccess({ children }) {
  const { currentUser, loading: currentUserLoading } = useAuthStore()
  const location = useLocation()

  if (currentUserLoading) {
    return <LoadingSpinner />
  }

  if (!currentUser) {
    return <Navigate to="/users/sign_in" state={{ from: location }} replace />
  }

  if (!currentUser.mastering_allowed) {
    return <Navigate to="/" replace />
  }

  return children
}

function isEditorialUser(user) {
  if (!user) return false
  return Boolean(
    user.is_admin ||
      ["owner", "admin", "editor", "archivist"].includes(user.role)
  )
}

function RequireAdmin({ children }) {
  const { currentUser, loading: currentUserLoading } = useAuthStore()
  const location = useLocation()

  if (currentUserLoading) {
    return <LoadingSpinner />
  }

  if (!currentUser) {
    return <Navigate to="/users/sign_in" state={{ from: location }} replace />
  }

  if (!isEditorialUser(currentUser)) {
    return (
      <main className="min-h-screen bg-[var(--kma-canvas)] px-6 py-24 text-[var(--kma-ink)]">
        <div className="mx-auto max-w-xl border border-[var(--kma-line)] bg-[var(--kma-surface)] p-10">
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[var(--kma-brass)]">
            Authorisation Required
          </p>
          <h1 className="mt-4 font-serif text-4xl font-normal">Editorial access restricted</h1>
          <p className="mt-4 text-sm leading-6 text-[var(--kma-ink-secondary)]">
            Your account ({currentUser.email}) does not have KMA Heritage Sounds editorial or catalogue administrator permissions. Signing in alone does not grant publishing access.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="/" className="bg-[var(--kma-brass)] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--kma-brass-ink)]">
              Return Home
            </a>
            <a href="/artist-workspace" className="border border-[var(--kma-line-strong)] px-5 py-2.5 text-[11px] uppercase tracking-[0.16em] text-[var(--kma-ink)]">
              Artist Workspace
            </a>
          </div>
        </div>
      </main>
    )
  }

  return children
}

function RequireProductSellerSetup({ children }) {
  const { currentUser, loading: currentUserLoading } = useAuthStore()
  const location = useLocation()

  if (currentUserLoading) {
    return <LoadingSpinner />
  }

  if (!currentUser) {
    return <Navigate to="/users/sign_in" state={{ from: location }} replace />
  }

  if (!currentUser.can_sell_products) {
    return <Navigate to={`/${currentUser.username}/products/new`} replace />
  }

  if (!currentUser.can_create_products) {
    return <StripeSellerSetupDialog backPath={`/${currentUser.username}/products`} />
  }

  return children
}

function LegacyPagesIndexRedirect() {
  return <Navigate to="/admin/pages" replace />
}

function LegacyPagesEditorRedirect() {
  const { id } = useParams()

  return <Navigate to={`/admin/pages/${id}/edit`} replace />
}

function UploadsDisabledNotice() {
  return (
    <main className="min-h-[70vh] bg-[var(--kma-canvas)] px-6 py-20 text-[var(--kma-ink)]">
      <div className="mx-auto max-w-2xl border border-[var(--kma-line)] bg-[var(--kma-surface)] p-10">
        <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[var(--kma-brass)]">
          Curated Catalogue Policy
        </p>
        <h1 className="mt-4 font-serif text-4xl font-normal leading-tight">
          Public music uploads are disabled
        </h1>
        <p className="mt-4 text-sm leading-7 text-[var(--kma-ink-secondary)]">
          Kulture Media Africa manages all audio ingestion, metadata verification, rights clearance, and publishing for KMA Heritage Sounds through its editorial catalogue desk. Artists and estates do not upload tracks directly to the public catalogue.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a
            href="/artists/apply"
            className="bg-[var(--kma-brass)] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--kma-brass-ink)]"
          >
            Apply as an Artist
          </a>
          <a
            href="/artist-workspace"
            className="border border-[var(--kma-line-strong)] px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--kma-ink)]"
          >
            Artist Workspace
          </a>
          <a
            href="/artists"
            className="border border-[var(--kma-line-strong)] px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--kma-ink)]"
          >
            Browse Catalogue
          </a>
        </div>
      </div>
    </main>
  )
}

function AppContent() {
  const { currentUser } = useAuthStore()
  const currentTrackId = useAudioStore((state) => state.currentTrackId)
  const { subscribe, unsubscribe, subscription } = useActionCable()
  const { toast } = useToast()
  const { currentLocale } = useLocaleStore()
  const location = useLocation()

  useEffect(() => {
    rememberSignInReturnPath(location)
  }, [location.pathname, location.search, location.hash])

  useEffect(() => {
    const flashElement = document.getElementById('flash-messages')
    if (flashElement) {
      try {
        const flashMessages = JSON.parse(flashElement.textContent || '{}')
        Object.entries(flashMessages).forEach(([type, message]) => {
          toast({
            description: message,
            variant: type === 'error' ? 'destructive' : undefined
          })
        })
      } catch (e) {
        console.error('Error parsing flash messages:', e)
      }
    }
  }, [toast])

  const handleNotification = (data) => {
    const { type, message, title, ...rest } = data

    console.log('Received notification:', data)
    switch (type) {
      case 'success':
      case 'error':
      case 'warning':
      case 'info':
        toast({
          title: title || type.charAt(0).toUpperCase() + type.slice(1),
          description: message,
          variant: type === 'error' ? 'destructive' : undefined,
          ...rest
        })
        break

      default:
        console.log('Unhandled notification:', data)
    }
  }

  useEffect(() => {
    if (currentUser) {
      // Subscribe to user-specific notifications
      const userChannel = subscribe(`NotificationsChannel`,
        { user_id: currentUser.id },
        {
          received: handleNotification
        }
      )

      // Subscribe to global events
      const globalChannel = subscribe('GlobalChannel', {}, {
        received: handleNotification
      })

      return () => {
        unsubscribe('NotificationsChannel')
        unsubscribe('GlobalChannel')
      }
    }
  }, [currentUser, subscription])

  console.info("LOCATION: ", location)

  const isPodcastRoute = /^\/[^/]+\/podcasts(\/|$)/.test(location.pathname)
  const isEventShowRoute = /^\/events\/[^/]+$/.test(location.pathname)
  const isAdmissionRoute = /^\/events\/[^/]+\/admission$/.test(location.pathname)
  const isArticleEditRoute = /^\/articles\/[^/]+\/edit$/.test(location.pathname)
  const isAlbumShowRoute = /^\/albums\/[^/]+$/.test(location.pathname)
  const isPageShowRoute = /^\/pages\/[^/]+$/.test(location.pathname)
  const isEmailTemplateEditRoute = /^\/email-templates\/[^/]+\/edit$/.test(location.pathname)
  const isAdminRoute = location.pathname === "/admin" || location.pathname.startsWith("/admin/")
  const isTenantInactiveRoute = location.pathname === "/inactive"
  const isRadioRoute = /^\/[^/]+\/radio$/.test(location.pathname)
  const isBroadcastHomeRoute =
    location.pathname === "/" &&
    !window.ENV?.TENANT_CENTRAL &&
    window.ENV?.TENANT_TEMPLATE === "broadcast"
  const isImmersiveStorefrontRoute = isRadioRoute || isBroadcastHomeRoute

  const shouldShowMusicLibraryLayout =
    !isAdminRoute &&
    !isTenantInactiveRoute &&
    !isImmersiveStorefrontRoute &&
    !isAdmissionRoute &&
    !isEventShowRoute &&
    !isArticleEditRoute &&
    !isAlbumShowRoute &&
    !isPageShowRoute &&
    !isEmailTemplateEditRoute &&
    !isPodcastRoute &&
    !location.pathname.includes("/users/sign_in") &&
    !location.pathname.includes("/users/sign_up") &&
    !location.pathname.includes("/forgot-password") &&
    !location.pathname.includes("/users/password/edit") &&
    !location.pathname.includes("editor") &&
    !location.pathname.includes("preview") &&
    !location.pathname.includes("conversations") &&
    !location.pathname.includes("press-kit") &&
    !location.pathname.includes("page-builder")

  const routes = (
    <Suspense fallback={<LoadingSpinner />}>
    <Routes>
      <Route path="/admin/*" element={<RequireAdmin><KmaEditorialAdmin /></RequireAdmin>} />

      <Route path="/pages" element={<RequireAdmin><LegacyPagesIndexRedirect /></RequireAdmin>} />
      <Route path="/pages/:id/edit" element={<RequireAdmin><LegacyPagesEditorRedirect /></RequireAdmin>} />
      <Route path="/pages/:slug" element={<PagesShow />} />
      <Route path="/newsletter" element={<RequireNewsletterAccess><Navigate to="/newsletter/contacts" replace /></RequireNewsletterAccess>} />
      <Route path="/newsletter/:tab" element={<RequireNewsletterAccess><NewsletterPage /></RequireNewsletterAccess>} />
      <Route path="/email-templates" element={<RequireNewsletterAccess><Navigate to="/newsletter/templates" replace /></RequireNewsletterAccess>} />
      <Route path="/email-templates/:id/edit" element={<RequireNewsletterAccess><EmailTemplateEditor /></RequireNewsletterAccess>} />

      <Route path="/users/sign_in" element={<Login />} />
      <Route path="/users/sign_up" element={<Register />} />
      <Route path="/users/invitation/accept" element={<AcceptInvitation />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/users/password/edit" element={<EditPassword />} />
      <Route path="/tenants/new" element={<RequireAuth><TenantOnboarding /></RequireAuth>} />
      <Route path="/tenants" element={<RequireAuth><TenantDashboard /></RequireAuth>} />
      <Route path="/tenants/:id/settings" element={<RequireAuth><TenantSettings /></RequireAuth>} />
      <Route path="/billing" element={<RequireAuth><TenantBilling /></RequireAuth>} />
      <Route path="/inactive" element={<TenantInactive />} />


      <Route path="/" element={<Home />} />
      <Route path="/albums/:slug" element={<AlbumPagesShow />} />

      <Route path="/courses" element={<CoursesIndex />} />

      <Route path="/courses/new" element={<RequireAuth> <CourseForm /> </RequireAuth>} />
      <Route path="/courses/:id/edit" element={<RequireAuth> <CourseForm /> </RequireAuth>} />
      <Route path="/courses/mine" element={<RequireAuth> <CoursesAdminPage /> </RequireAuth>} />
      <Route path="/courses/:id" element={<CourseShow />} />
      <Route path="/courses/:id/lessons/:lesson_id" element={<LessonShow />} />

      <Route path="/sales" element={<RequireAuth><MySales /></RequireAuth>} />
      <Route path="/sales/:id/product_show" element={<RequireAuth><SalesProductShow /></RequireAuth>} />
      <Route path="/purchases" element={<RequireAuth><MyPurchases /></RequireAuth>} />
      <Route path="/purchases/:tab" element={<RequireAuth><MyPurchases /></RequireAuth>} />
      <Route path="/articles" element={<ArticlesIndex />} />
      <Route path="/articles/c/:categorySlug" element={<ArticlesIndex />} />

      <Route path="/articles/mine" element={<RequireAuth><MyArticles /></RequireAuth>} />
      <Route path="/articles/:id/edit" element={<RequireAuth><EditArticle /></RequireAuth>} />
      <Route path="/articles/:slug/preview" element={<ArticleShow preview={true} />} />
      <Route path="/articles/:slug" element={<ArticleShow />} />

      <Route path="/events" element={<EventsIndex />} />
      <Route path="/events/mine" element={<RequireAuth><MyEvents /></RequireAuth>} />
      <Route path="/events/:slug" element={<EventShow />} />
      <Route path="/events/:slug/admission" element={<RequireAuth><EventAdmission /></RequireAuth>} />
      <Route path="/events/:slug/reports" element={<RequireAuth><main className="container mx-auto max-w-6xl py-6"><Reports /></main></RequireAuth>} />
      <Route path="/events/:slug/editor" element={<RequireAuth><EventSiteEditor /></RequireAuth>} />
      <Route path="/events/:slug/preview" element={<RequireAuth><EventSitePreview /></RequireAuth>} />
      <Route path="/events/:slug/preview/:pageId" element={<RequireAuth><EventSitePreview /></RequireAuth>} />
      <Route path="/events/:slug/edit" element={<RequireAuth><EventEdit /></RequireAuth>}>
        <Route index element={<Overview />} />
        <Route path="schedule" element={<Schedule />} />
        <Route path="teams" element={<Teams />} />
        <Route path="tickets" element={<Tickets />} />
        <Route path="site" element={<Site />} />
        <Route path="email-lists" element={<EventLists />} />
        <Route path="streaming" element={<Streaming />} />
        <Route path="attendees" element={<Attendees />} />
        <Route path="recordings" element={<Recordings />} />
        <Route path="reports" element={<Reports />} />
        <Route path="settings" element={<Settings />} />
      </Route>

      <Route path="/events/:slug/event_purchases/:purchase_id/failure" element={<CheckoutFailure />} />
      <Route path="/events/:slug/event_purchases/:purchase_id/success" element={<EventCheckoutSuccess />} />
      <Route path="/events/:slug/event_tickets/:id" element={<EventTicketShow />} />

      <Route path="/turn" element={<SpinningVideo />} />
      <Route path="/tracks" element={<TracksIndex />} />
      <Route path="/dj-sets" element={<TracksIndex mode="dj_sets" endpoint="/dj-sets.json" showSupplemental={false} />} />
      <Route path="/tracks/new" element={<UploadsDisabledNotice />} />
      <Route path="/tracks/:slug/masterings" element={<UploadsDisabledNotice />} />
      <Route path="/tracks/:slug/masterings/new" element={<UploadsDisabledNotice />} />
      <Route path="/tracks/:slug/masterings/:masterId" element={<UploadsDisabledNotice />} />
      <Route path="/tracks/:slug" element={<TrackShow />} />
      <Route path="/playlists" element={<PlaylistsIndex />} />
      <Route path="/playlists/:slug" element={<PlaylistShow />} />
      <Route path="/releases" element={<ReleasesList />} />
      <Route path="/releases/new" element={<UploadsDisabledNotice />} />
      <Route path="/releases/:id/edit" element={<UploadsDisabledNotice />} />
      <Route path="/releases/:id/editor" key="release-editor" element={<UploadsDisabledNotice />} />

      <Route path="/releases/:id/preview" element={<ReleasePagesPreview />} />
      <Route path="/releases/:id/preview/:pageId" element={<ReleasePagesPreview />} />
      <Route path="/releases/:id" element={<ReleasePreview />} />
      <Route path="/albums" element={<AlbumsIndex />} />
      <Route path="/legacy" element={<KmaLegacyIndex />} />
      <Route path="/stories" element={<KmaStoriesIndex />} />
      <Route path="/stories/:slug" element={<KmaStoryShow />} />
      <Route path="/about" element={<KmaAboutPage />} />
      <Route path="/artist-workspace" element={<RequireAuth><KmaArtistWorkspace /></RequireAuth>} />
      <Route path="/artists" element={<KmaArtistCatalogueIndex />} />
      <Route path="/artists/apply" element={<KmaArtistApplicationForm />} />
      <Route path="/artists/:slug" element={<KmaArtistCatalogueShow />} />
      <Route path="/community/artists" element={<ArtistsIndex />} />
      <Route path="/catalogue/artists" element={<KmaArtistCatalogueIndex />} />
      <Route path="/catalogue/artists/:slug" element={<KmaArtistCatalogueShow />} />
      <Route path="/store" element={<StoreIndex />} />
      <Route path="/store/:type" element={<CategoryView />} />
      <Route path="/demo/alerts" element={<InterestAlertDemo />} />
      <Route path="/:username/products/new" element={<RequireAuth><ProductNew /></RequireAuth>} />
      <Route path="/:username/products/gear/new" element={<RequireProductSellerSetup><GearForm /></RequireProductSellerSetup>} />
      <Route path="/:username/products/music/new" element={<RequireProductSellerSetup><MusicForm /></RequireProductSellerSetup>} />
      <Route path="/:username/products/merch/new" element={<RequireProductSellerSetup><MerchForm /></RequireProductSellerSetup>} />
      <Route path="/:username/products/accessory/new" element={<RequireProductSellerSetup><AccessoryForm /></RequireProductSellerSetup>} />
      <Route path="/:username/products/service/new" element={<RequireProductSellerSetup><ServiceForm /></RequireProductSellerSetup>} />
      <Route path="/:username/products/:slug/edit" element={<RequireAuth><ProductEdit /></RequireAuth>} />
      <Route path="/:username/podcasts" element={<PodcastLayout />}>
        <Route index element={<PodcastsIndex />} />
        <Route path=":id" element={<PodcastShow />} />
      </Route>
      <Route path="/:username/about" element={<UserAbout />} />
      <Route path="/:username/links" element={<UserLinks />} />
      <Route path="/:username/radio" element={<RadioPage />} />
      <Route path="/:username/settings" element={<MySettings />}>
        <Route index element={<ProfileForm />} />
        <Route path="profile" element={<ProfileForm />} />
        <Route path="email" element={<EmailSettings />} />
        <Route path="notifications" element={<NotificationSettings />} />
        <Route path="social_links" element={<SocialLinksSettings />} />
        <Route path="podcast" element={<PodcastSettings />} />
        <Route path="radio" element={<RadioSettings />} />
        <Route path="integrations" element={<IntegrationsSettings />} />
        <Route path="stripe" element={<StripeSettings />} />
        <Route path="transbank" element={<TransbankSettings />} />
        <Route path="invitations" element={<InvitationsSettings />} />
        <Route path="security" element={<SecuritySettings />} />
      </Route>

      <Route path="/checkout/success" element={<CheckoutSuccess />} />
      <Route path="/checkout/failure" element={<CheckoutFailure />} />

      <Route path="/conversations" element={<RequireAuth><ConversationsIndex /></RequireAuth>} />
      <Route path="/conversations/new" element={<RequireAuth><NewConversation /></RequireAuth>} />
      <Route path="/conversations/:conversationId" element={<RequireAuth><ConversationsIndex /></RequireAuth>} />

      <Route path="/search" element={<SearchView />} />
      <Route path="/library/likes" element={<RequireAuth><LikedTracks /></RequireAuth>} />
      <Route path="/service_bookings" element={<RequireAuth><ServiceBookings /></RequireAuth>} />
      <Route path="/service_bookings/:id" element={<RequireAuth><ServiceBookingDetail /></RequireAuth>} />
      <Route path="/service_booking_proposals" element={<RequireAuth><ServiceBookingProposals /></RequireAuth>} />
      <Route path="/service_booking_proposals/:id" element={<RequireAuth><ServiceBookingProposalDetail /></RequireAuth>} />
      <Route path="/account_connections/new" element={<RequireAuth><AccountConnectionForm /></RequireAuth>} />

      <Route path="/:username/press-kit" element={<PressKitPage />} />

      <Route path="/:username/*" element={<UserShow />}>
        <Route index element={<UserHome />} />
        <Route path="tracks" element={<UserTracks />} />
        <Route path="mixes" element={<UserTracks mode="mixes" />} />
        <Route path="playlists" element={<UserPlaylists namespace="playlists" />} />
        <Route path="articles" element={<UserArticles />} />
        <Route path="reposts" element={<UserReposts />} />
        <Route path="artists" element={<UserArtists />} />
        <Route path="albums" element={<UserPlaylists namespace="albums" />} />
        <Route path="insights" element={<RequireAuth><UserInsights /></RequireAuth>} />
        <Route path="products" element={<UserProducts />} />
        <Route path="products/:slug" element={<ProductShow />} />
      </Route>
    </Routes>
    </Suspense>
  )

  const showAudioPlayer =
    Boolean(currentTrackId) &&
    !isAdminRoute &&
    !isAdmissionRoute &&
    !isImmersiveStorefrontRoute
  const useLibraryShell = shouldShowMusicLibraryLayout && (Boolean(currentUser) || Boolean(currentTrackId))

  return (
    <div className="min-h-screen bg-[var(--kma-canvas)] text-[var(--kma-ink)] transition-colors duration-300">
      {!isAdminRoute && !isAdmissionRoute && !isImmersiveStorefrontRoute && <UserMenu />}
      <div className={cn(showAudioPlayer && "pb-24", useLibraryShell && "px-4 py-4 sm:px-6 lg:px-8")}>
        {useLibraryShell ? (
          <AppMusicLibraryLayout>{routes}</AppMusicLibraryLayout>
        ) : (
          routes
        )}
      </div>

      <CartSignInDialog />
      <Toaster />
      {showAudioPlayer && <AudioPlayer />}

      {
        !isAdminRoute &&
        !location.pathname.includes('edit') &&
        !location.pathname.includes('new') &&
        !location.pathname.includes('editor') &&
        !location.pathname.includes('preview') &&
        !location.pathname.includes('albums') &&
        !isPodcastRoute &&
        !location.pathname.includes('page-builder') &&
        !location.pathname.includes('conversations') &&
        !location.pathname.includes('press-kit') &&
        !isAdmissionRoute &&
        !isImmersiveStorefrontRoute &&
        (
          <Footer />
        )
      }
    </div>
  )
}

export default function AppRouter() {
  return (
    <MotionConfig reducedMotion="user">
      <TenantThemeProvider theme={window.ENV?.TENANT_THEME} template={window.ENV?.TENANT_TEMPLATE}>
        <BrowserRouter>
          <ScrollRestoration />
          <AppContent />
        </BrowserRouter>
      </TenantThemeProvider>
    </MotionConfig>
  )
}
