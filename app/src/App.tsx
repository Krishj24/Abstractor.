import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom"
import { AnimatePresence, MotionConfig } from "motion/react"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { SessionProvider } from "@/components/session"
import { useTheme } from "@/components/theme-provider"
import { PageFade, ShellLayout, ZoomThrough } from "@/components/transitions"
import Admin from "@/screens/Admin"
import ArtifactPage from "@/screens/ArtifactPage"
import Drift from "@/screens/Drift"
import Feed from "@/screens/Feed"
import FolderPage from "@/screens/FolderPage"
import Folders from "@/screens/Folders"
import Index from "@/screens/Index"
import Landing from "@/screens/Landing"
import Leaderboards from "@/screens/Leaderboards"
import Profile from "@/screens/Profile"
import Settings from "@/screens/Settings"
import Submit from "@/screens/Submit"

function ThemedToaster() {
  const { theme } = useTheme()
  return <Toaster theme={theme} position="bottom-center" />
}

const FULL_SCREEN = ["/", "/welcome", "/drift", "/screens"]

function AnimatedRoutes() {
  const location = useLocation()
  // Every page inside the app frame shares one key, so the frame never remounts;
  // the frame animates its own content. Full-screen pages each get their own key.
  const section = FULL_SCREEN.includes(location.pathname) ? location.pathname : "app"

  return (
    <AnimatePresence mode="wait" onExitComplete={() => window.scrollTo({ top: 0, behavior: "instant" })}>
      <Routes location={location} key={section}>
        {/* The front door is the first thing anyone sees. */}
        <Route path="/" element={<ZoomThrough><Landing /></ZoomThrough>} />
        <Route path="/welcome" element={<Navigate to="/" replace />} />
        {/* Prototype map of every screen. */}
        <Route path="/screens" element={<PageFade><Index /></PageFade>} />
        <Route path="/drift" element={<PageFade><Drift /></PageFade>} />
        <Route element={<ShellLayout />}>
          <Route path="/feed" element={<Feed />} />
          <Route path="/feed/newcomer" element={<Feed key="newcomer" variant="newcomer" />} />
          <Route path="/feed/empty" element={<Feed key="empty" variant="empty" />} />
          <Route path="/a/:id" element={<ArtifactPage />} />
          <Route path="/a/:id/edit" element={<Submit />} />
          <Route path="/submit" element={<Submit />} />
          <Route path="/u/:handle" element={<Profile />} />
          <Route path="/boards" element={<Leaderboards />} />
          <Route path="/boards/long" element={<Leaderboards key="long" variant="long" />} />
          <Route path="/boards/quiet" element={<Leaderboards key="quiet" variant="quiet" />} />
          <Route path="/folders" element={<Folders />} />
          <Route path="/folders/:id" element={<FolderPage />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/admin" element={<Admin />} />
        </Route>
      </Routes>
    </AnimatePresence>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <MotionConfig reducedMotion="user">
        <TooltipProvider>
          <SessionProvider>
            <AnimatedRoutes />
            <ThemedToaster />
          </SessionProvider>
        </TooltipProvider>
      </MotionConfig>
    </BrowserRouter>
  )
}

export default App
