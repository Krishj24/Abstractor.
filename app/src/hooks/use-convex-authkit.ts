import * as React from "react"
import { useAuth } from "@workos-inc/authkit-react"
import { fetchConvexToken } from "@/lib/auth-token"

/** The WorkOS session in the shape ConvexProviderWithAuth wants. */
export function useConvexAuthKit() {
  const { isLoading, user, getAccessToken } = useAuth()
  const isAuthenticated = !!user

  const fetchAccessToken = React.useCallback(
    ({ forceRefreshToken }: { forceRefreshToken: boolean }) =>
      fetchConvexToken(getAccessToken, forceRefreshToken),
    [getAccessToken]
  )

  return React.useMemo(
    () => ({ isLoading, isAuthenticated, fetchAccessToken }),
    [isLoading, isAuthenticated, fetchAccessToken]
  )
}
