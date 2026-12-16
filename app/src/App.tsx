import type * as React from "react"
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom"
import { AnimatePresence, MotionConfig } from "motion/react"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { GuideProvider } from "@/components/AppGuide"
import { MoodSync } from "@/components/MoodSync"
import { SiteThemeSync } from "@/components/SiteThemeSync"
import { VisitPing } from "@/components/VisitPing"
import { SessionProvider } from "@/components/session"
import { ChatKeysProvider } from "@/components/chat-keys"
import { useTheme } from "@/components/theme-provider"
import { PageFade, ShellLayout, ZoomThrough } from "@/components/transitions"
import { ErrorBoundary } from "@/components/ErrorBoundary"
import { RequireMember } from "@/components/RequireMember"
import Admin from "@/screens/Admin"
import ArtifactPage from "@/screens/ArtifactPage"
import Callback from "@/screens/Callback"
import Drift from "@/screens/Drift"
import Feed from "@/screens/Feed"
import Contact from "@/screens/Contact"
import FolderPage from "@/screens/FolderPage"
import Folders from "@/screens/Folders"
import Landing from "@/screens/Landing"
import Messages from "@/screens/Messages"
import Leaderboards from "@/screens/Leaderboards"
import Login from "@/screens/Login"
import NotFound from "@/screens/NotFound"
import Privacy from "@/screens/Privacy"
import Profile from "@/screens/Profile"
import Settings from "@/screens/Settings"
import Submit from "@/screens/Submit"

function ThemedToaster() {
  const { isDark } = useTheme()
  return <Toaster theme={isDark ? "dark" : "light"} position="bottom-center" />
}

function Members({ children }: { children: React.ReactNode }) {
  return <RequireMember inline>{children}</RequireMember>
}

const FULL_SCREEN = ["/", "/welcome", "/drift", "/callback", "/login"]

function AnimatedRoutes() {
  const location = useLocation()
  // Every page inside the app frame shares one key, so the frame never remounts;
  // the frame animates its own content. Full-screen pages each get their own key.
  const section = FULL_SCREEN.includes(location.pathname) ? location.pathname : "app"

  return (
    <ErrorBoundary resetKey={location.pathname}>
    <AnimatePresence mode="wait" onExitComplete={() => window.scrollTo({ top: 0, behavior: "instant" })}>
      <Routes location={location} key={section}>
        {/* The front door is the first thing anyone sees. */}
        <Route path="/" element={<ZoomThrough><Landing /></ZoomThrough>} />
        <Route path="/welcome" element={<Navigate to="/" replace />} />
        <Route path="/callback" element={<Callback />} />
        <Route path="/login" element={<Login />} />
        {/* The guide is a popup, not a page: old /install links land in the gallery with it open. */}
        <Route path="/install" element={<Navigate to="/feed" replace state={{ guide: "phone" }} />} />
        {/* The gallery is open to look at: cards, pitches, the top of the charts. Opening an
            artifact live, Drift, the rest of the feed and posting/saving/reviewing need an account;
            sign-in lands people back on the same page. */}
        <Route path="/drift" element={<RequireMember reason="Join us to drift: we learn your taste as you go."><PageFade><Drift /></PageFade></RequireMember>} />
        <Route element={<ShellLayout />}>
          <Route path="/feed" element={<Feed />} />
          <Route path="/a/:id" element={<ArtifactPage />} />
          <Route path="/u/:handle" element={<Profile />} />
          <Route path="/boards" element={<Leaderboards />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/a/:id/edit" element={<Members><Submit /></Members>} />
          <Route path="/submit" element={<Members><Submit /></Members>} />
          <Route path="/folders" element={<Members><Folders /></Members>} />
          <Route path="/folders/:id" element={<Members><FolderPage /></Members>} />
          <Route path="/messages" element={<Members><Messages /></Members>} />
          <Route path="/messages/:handle" element={<Members><Messages /></Members>} />
          <Route path="/settings" element={<Members><Settings /></Members>} />
          <Route path="/admin" element={<Members><Admin /></Members>} />
        <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </AnimatePresence>
    </ErrorBoundary>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <MotionConfig reducedMotion="user">
        <TooltipProvider>
          <SessionProvider>
            <ChatKeysProvider>
              <SiteThemeSync />
              <VisitPing />
              <MoodSync />
              <GuideProvider>
                <AnimatedRoutes />
              </GuideProvider>
              <ThemedToaster />
            </ChatKeysProvider>
          </SessionProvider>
        </TooltipProvider>
      </MotionConfig>
    </BrowserRouter>
  )
}

export default App
