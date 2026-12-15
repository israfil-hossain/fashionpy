import { revalidateTag } from 'next/cache';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';

import { sdk } from '@/lib/client';
import { mergeGuestCartOnLogin } from '@/lib/data/cart-merge';
import { AUTH_RETURN_COOKIE } from '@/lib/data/cookies';
import { getBaseUrl } from '@/lib/helpers/base-url';
import { safeRedirectPath } from '@/lib/helpers/safe-redirect';
import { decodeJwt } from '@/lib/helpers/token';

export const runtime = 'nodejs';

type CallbackResponse = {
  token?: string;
  mfa_required?: boolean;
  verification_required?: boolean;
};

// request.nextUrl.origin is the container-internal address behind the
// reverse proxy (e.g. https://0.0.0.0:3000 in production), so redirects
// must use the public base URL from the environment.
const publicOrigin = () => getBaseUrl();

const redirectLogin = (returnTo?: string | null) => {
  const url = new URL('/login', publicOrigin());
  if (returnTo) {
    url.searchParams.set('redirect', returnTo);
  }
  return NextResponse.redirect(url);
};

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get('code');
  const state = searchParams.get('state');

  // Where to land after sign-in (e.g. back at checkout with the guest cart),
  // stashed by loginWithGoogle before the OAuth round-trip.
  const returnTo = safeRedirectPath(
    request.cookies.get(AUTH_RETURN_COOKIE)?.value
  );

  // Google returns `error` (e.g. access_denied) when the user cancels.
  if (searchParams.get('error') || !code || !state) {
    return redirectLogin(returnTo);
  }

  let token: string;
  try {
    const result = await (sdk.auth.$actorType.$authProvider.callback.query({
      $actorType: 'customer',
      $authProvider: 'google',
      code,
      state,
    } as never) as unknown as Promise<CallbackResponse>);

    if (!result?.token || result.mfa_required || result.verification_required) {
      return redirectLogin(returnTo);
    }

    token = result.token;
  } catch {
    return redirectLogin(returnTo);
  }

  const decoded = decodeJwt(token) as {
    actor_id?: string;
    user_metadata?: {
      email?: string;
      given_name?: string;
      family_name?: string;
    };
  } | null;

  // First sign-in with Google: the token has no linked customer yet, so create
  // one from the Google profile and refresh the token to pick up the actor.
  if (decoded && !decoded.actor_id && decoded.user_metadata?.email) {
    const authHeaders = { authorization: `Bearer ${token}` };

    try {
      await (sdk.store.customers.mutate({
        email: decoded.user_metadata.email,
        first_name: decoded.user_metadata.given_name,
        last_name: decoded.user_metadata.family_name,
        fetchOptions: { headers: authHeaders },
      } as never) as unknown as Promise<unknown>);
    } catch {
      // A customer with this email may already exist (signed up with password);
      // continue and let the refresh surface any real failure.
    }

    try {
      const refreshed = await (sdk.auth.token.refresh.mutate({
        fetchOptions: { headers: authHeaders },
      } as never) as unknown as Promise<CallbackResponse>);

      if (refreshed?.token) {
        token = refreshed.token;
      }
    } catch {
      // Keep the original token; /user will fall back to login if it is unusable.
    }
  }

  // Link/merge the guest cart into the customer's saved cart, mirroring the
  // email/password login flow. The returned id is written back below so the
  // browser points at the merged cart.
  let targetCartId: string | null = null;
  try {
    targetCartId = await mergeGuestCartOnLogin({
      headers: { authorization: `Bearer ${token}` },
      guestCartId: request.cookies.get('_medusa_cart_id')?.value ?? null,
    });
  } catch (error) {
    console.error('[auth] guest cart merge failed:', error);
  }

  const cookieStore = await cookies();
  const cacheId = cookieStore.get('_medusa_cache_id')?.value;
  if (cacheId) {
    revalidateTag(`customers-${cacheId}`, 'max');
  }

  const response = NextResponse.redirect(
    new URL(returnTo ?? '/user', publicOrigin())
  );
  response.cookies.set('_medusa_jwt', token, {
    maxAge: 60 * 60 * 24 * 7,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });
  response.cookies.set(AUTH_RETURN_COOKIE, '', { maxAge: -1 });
  if (targetCartId) {
    response.cookies.set('_medusa_cart_id', targetCartId, {
      maxAge: 60 * 60 * 24 * 30,
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });
  }

  return response;
}
