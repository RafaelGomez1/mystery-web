import { Outlet } from 'react-router'
import { AuthProvider } from './AuthProvider'

/** The routes that need a sign-in. Split out so the Display and the Detectives never download Auth0. */
export default function AuthLayout() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  )
}
