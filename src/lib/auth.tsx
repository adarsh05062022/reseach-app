import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User as SBUser } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { ensureDefaultWorkspace } from './workspaces';

/** Simplified user shape exposed to the rest of the app. */
export interface AppUser {
  id: string;
  email: string;
  name: string;
}

interface AuthContextValue {
  user: AppUser | null;
  loading: boolean;
  signUp: (email: string, password: string, name: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toAppUser(sb: SBUser): AppUser {
  return {
    id: sb.id,
    email: sb.email ?? '',
    name:
      (sb.user_metadata?.full_name as string | undefined) ??
      (sb.user_metadata?.name as string | undefined) ??
      sb.email?.split('@')[0] ??
      'Researcher',
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Restore session on first load.
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ? toAppUser(session.user) : null);
      setLoading(false);
    });

    // Keep state in sync with Supabase auth changes (sign-in, sign-out, OAuth redirect).
    // On first sign-in/up, ensure the user has an Unsorted workspace.
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        const sbUser = session?.user ?? null;
        setUser(sbUser ? toAppUser(sbUser) : null);
        setLoading(false);
        if (sbUser && (event === 'SIGNED_IN' || event === 'USER_UPDATED')) {
          ensureDefaultWorkspace(sbUser.id).catch(console.error);
        }
      },
    );
    return () => subscription.unsubscribe();
  }, []);

  async function signUp(emailRaw: string, password: string, name: string) {
    const email = emailRaw.trim().toLowerCase();
    if (password.length < 6) throw new Error('Password must be at least 6 characters.');
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: name.trim() || email.split('@')[0] } },
    });
    if (error) throw new Error(error.message);
    // Create the Unsorted workspace immediately so the library isn't empty.
    if (data.user) {
      await ensureDefaultWorkspace(data.user.id).catch(console.error);
    }
  }

  async function signIn(emailRaw: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({
      email: emailRaw.trim().toLowerCase(),
      password,
    });
    if (error) throw new Error(error.message);
  }

  async function signInWithGoogle() {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) throw new Error(error.message);
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, signUp, signIn, signInWithGoogle, signOut }),
    [user, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useUserId(): string {
  const { user } = useAuth();
  if (!user) throw new Error('Not signed in');
  return user.id;
}
