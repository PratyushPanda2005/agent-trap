import { useEffect, type ReactNode } from "react";
import {
  ClerkProvider,
  SignIn as ClerkSignIn,
  UserButton,
  useAuth,
} from "@clerk/react";
import { API_URL, setTokenSource } from "./api";
import { SignIn } from "./SignIn";

/** Demo mode has nothing to protect, so it never loads Clerk. */
const clerkKey: string | undefined = API_URL
  ? import.meta.env.VITE_CLERK_PUBLISHABLE_KEY
  : undefined;

function TokenBridge() {
  const { getToken } = useAuth();
  useEffect(() => setTokenSource(() => getToken()), [getToken]);
  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  if (!clerkKey) return children;
  return (
    <ClerkProvider publishableKey={clerkKey} afterSignOutUrl="/dashboard">
      <TokenBridge />
      {children}
    </ClerkProvider>
  );
}

function ClerkAccount({ onChange }: { onChange: () => void }) {
  const { isLoaded, userId } = useAuth();
  // Reload when someone signs in, out, or switches account.
  useEffect(() => {
    if (isLoaded) onChange();
  }, [isLoaded, userId, onChange]);
  return <UserButton />;
}

export function Account({ onChange }: { onChange: () => void }) {
  return clerkKey ? (
    <ClerkAccount onChange={onChange} />
  ) : (
    <div className="metal-chip avatar">AT</div>
  );
}

function ClerkPanel({ message }: { message: string }) {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <p>Loading sign-in…</p>;
  if (isSignedIn) return <p role="alert">{message}</p>;
  return <ClerkSignIn routing="hash" withSignUp />;
}

export function SignInPanel(props: { message: string; retry: () => void }) {
  return clerkKey ? (
    <ClerkPanel message={props.message} />
  ) : (
    <SignIn {...props} />
  );
}
