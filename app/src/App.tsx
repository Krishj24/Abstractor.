import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom"
import { AnimatePresence, MotionConfig } from "motion/react"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { MoodSync } from "@/components/MoodSync"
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
import FolderPage from "@/screens/FolderPage"
import Folders from "@/screens/Folders"
import Landing from "@/screens/Landing"
import Messages from "@/screens/Messages"
import Leaderboards from "@/screens/Leaderboards"
import NotFound from "@/screens/NotFound"
import Profile from "@/screens/Profile"
import Settings from "@/screens/Settings"
import Submit from "@/screens/Submit"

function ThemedToaster() {
  const { isDark } = useTheme()
  return <Toaster theme={isDark ? "dark" : "light"} position="bottom-center" />
}

const FULL_SCREEN = ["/", "/welcome", "/drift", "/callback"]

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
        {/* Everything past the front door is members-only. */}
        <Route path="/drift" element={<RequireMember><PageFade><Drift /></PageFade></RequireMember>} />
        <Route element={<RequireMember><ShellLayout /></RequireMember>}>
          <Route path="/feed" element={<Feed />} />
          <Route path="/a/:id" element={<ArtifactPage />} />
          <Route path="/a/:id/edit" element={<Submit />} />
          <Route path="/submit" element={<Submit />} />
          <Route path="/u/:handle" element={<Profile />} />
          <Route path="/boards" element={<Leaderboards />} />
          <Route path="/folders" element={<Folders />} />
          <Route path="/folders/:id" element={<FolderPage />} />
          <Route path="/messages" element={<Messages />} />
          <Route path="/messages/:handle" element={<Messages />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/admin" element={<Admin />} />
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
              <MoodSync />
              <AnimatedRoutes />
              <ThemedToaster />
            </ChatKeysProvider>
          </SessionProvider>
        </TooltipProvider>
      </MotionConfig>
    </BrowserRouter>
  )
}

export default App
