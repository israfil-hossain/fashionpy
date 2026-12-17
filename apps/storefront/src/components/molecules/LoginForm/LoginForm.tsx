'use client';

import { useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { FieldError, FieldValues, FormProvider, useForm, useFormContext } from 'react-hook-form';

import { Button } from '@/components/atoms/Button/Button';
import { Alert } from '@/components/atoms/Alert/Alert';
import { LabeledInput } from '@/components/cells';
import { login, loginWithGoogle, transferCart } from '@/lib/data/customer';
import { safeRedirectPath } from '@/lib/helpers/safe-redirect';
import { reloadForStaleServerAction } from '@/lib/helpers/stale-server-action';
import { toast, flashToast } from '@/lib/helpers/toast';
import { GoogleIcon } from '@/icons';

import { LoginFormData, loginFormSchema } from './schema';

export const LoginForm = ({
  onSuccess,
  modal = false
}: {
  onSuccess?: () => void | Promise<void>;
  modal?: boolean;
}) => {
  const methods = useForm<LoginFormData>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: '',
      password: ''
    }
  });

  return (
    <FormProvider {...methods}>
      <Form onSuccess={onSuccess} modal={modal} />
    </FormProvider>
  );
};

const Form = ({
  onSuccess,
  modal = false
}: {
  onSuccess?: () => void | Promise<void>;
  modal?: boolean;
}) => {
  const [isAuthError, setIsAuthError] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const {
    handleSubmit,
    register,
    formState: { errors, isSubmitting }
  } = useFormContext();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const locale =
    pathname.split('/')[1] || process.env.NEXT_PUBLIC_DEFAULT_REGION || 'bd';
  const localize = (path: string) =>
    path.startsWith(`/${locale}/`) || path === `/${locale}`
      ? path
      : `/${locale}${path.startsWith('/') ? path : `/${path}`}`;
  const isSessionExpired = searchParams.get('sessionExpired') === 'true';
  const isSessionRequired = searchParams.get('sessionRequired') === 'true';
  // SPEC-011: return target (e.g. the chatbot gate's `/?chat=1`); only
  // same-site relative paths are honoured.
  const returnTo = safeRedirectPath(searchParams.get('redirect'));

  const submit = async (data: FieldValues) => {
    const formData = new FormData();
    formData.append('email', data.email);
    formData.append('password', data.password);

    try {
      const res = await login(formData);

      if (res.success) {
        await transferCart().catch(() => undefined);
        flashToast.afterReload({
          title: 'Welcome back',
          description: 'You are now logged in.'
        });
        if (onSuccess) {
          // Login modal: the caller decides what happens next (close +
          // resume the blocked action) instead of navigating away.
          await onSuccess();
          return;
        }
        // Full navigation so the server layout re-renders with the fresh
        // session — the client router can otherwise reuse the cached
        // logged-out layout (SPEC-011 chatbot gate depends on it).
        window.location.href = localize(returnTo ?? '/user');
      } else {
        toast.error({ title: res.message || 'An error occurred. Please try again.' });
      }
    } catch (error) {
      // Tab opened before the last deploy: its server-action ids no
      // longer exist (409). Reload to pick up the current build instead
      // of failing every retry.
      if (reloadForStaleServerAction(error)) {
        return;
      }
      toast.error({ title: 'An error occurred. Please try again.' });
    }

    setIsAuthError(false);
  };

  const submitGoogle = async () => {
    setIsGoogleSubmitting(true);
    try {
      // Modal: OAuth leaves the page, so return to wherever the buyer was
      // when they were gated (their pending intent survives in sessionStorage).
      const target = modal ? window.location.pathname : (returnTo ?? undefined);
      const res = await loginWithGoogle(target);

      if (res.success && 'location' in res && res.location) {
        window.location.href = res.location;
        return;
      }

      toast.error({ title: !res.success ? res.message : 'An error occurred. Please try again.' });
    } catch (error) {
      if (reloadForStaleServerAction(error)) {
        return;
      }
      toast.error({ title: 'Unable to start Google sign-in. Please try again.' });
    } finally {
      setIsGoogleSubmitting(false);
    }
  };

  const clearApiError = () => {
    isAuthError && setIsAuthError(false);
  };

  const getAuthMessage = () => {
    if (isSessionExpired) {
      return 'Your session has expired. Please log in to continue.';
    }
    if (isSessionRequired) {
      return 'Please log in to continue.';
    }
    return null;
  };

  const authMessage = getAuthMessage();

  const alert = authMessage ? (
    <Alert
      title={authMessage}
      className="w-full"
      icon
      data-testid="login-auth-alert"
    />
  ) : null;

  const content = (
    <>
      {alert}
      <div
        className="rounded-sm border p-4"
        data-testid="login-form-container"
      >
        <h1 className="heading-md mb-8 uppercase text-primary">Log in</h1>
          <form
            onSubmit={handleSubmit(submit)}
            data-testid="login-form"
          >
            <div className="space-y-4">
              <LabeledInput
                label="E-mail"
                placeholder="Your e-mail address"
                error={
                  (errors.email as FieldError) ||
                  (isAuthError ? ({ message: '' } as FieldError) : undefined)
                }
                data-testid="login-email-input"
                {...register('email', {
                  onChange: clearApiError
                })}
              />
              <LabeledInput
                label="Password"
                placeholder="Your password"
                type="password"
                error={
                  (errors.password as FieldError) ||
                  (isAuthError ? ({ message: '' } as FieldError) : undefined)
                }
                data-testid="login-password-input"
                {...register('password', {
                  onChange: clearApiError
                })}
              />
            </div>

            <Link
              href="/forgot-password"
              className="label-md mt-4 block text-right uppercase text-action-on-secondary"
              data-testid="login-forgot-password-link"
            >
              Forgot your password?
            </Link>

            <Button
              className="mt-8 w-full uppercase"
              disabled={isSubmitting}
              loading={isSubmitting}
              data-testid="login-submit-button"
            >
              Log in
            </Button>
          </form>

          <div className="mt-6 flex items-center gap-4">
            <div className="h-px flex-1 bg-secondary" />
            <span className="label-md uppercase text-secondary">or</span>
            <div className="h-px flex-1 bg-secondary" />
          </div>

          <Button
            variant="tonal"
            className="mt-4 w-full uppercase"
            disabled={isGoogleSubmitting}
            onClick={submitGoogle}
            data-testid="login-google-button"
          >
            <span className="flex items-center justify-center gap-2">
              <GoogleIcon size={18} />
              Continue with Google
            </span>
          </Button>
        </div>

        {modal && (
          <p className="label-md text-secondary">
            Don&apos;t have an account yet?{' '}
            <Link
              href={`/register?redirect=${encodeURIComponent(typeof window !== 'undefined' ? window.location.pathname : '/')}`}
              className="text-action-on-secondary uppercase"
              data-testid="login-modal-register-link"
            >
              Create account
            </Link>
          </p>
        )}
        {!modal && (
          <div className="rounded-sm border p-4">
            <h2 className="heading-md mb-4 uppercase text-primary">
              Don&apos;t have an account yet?
            </h2>
            <Link
              href={
                returnTo
                  ? `/register?redirect=${encodeURIComponent(returnTo)}`
                  : '/register'
              }
              data-testid="login-register-link"
            >
              <Button
                variant="tonal"
                className="mt-8 flex w-full justify-center uppercase"
              >
                Create account
              </Button>
            </Link>
          </div>
        )}
    </>
  );

  if (modal) {
    return <div className="space-y-4">{content}</div>;
  }

  return (
    <main className="container" data-testid="login-page">
      <div className="mx-auto mt-6 w-full max-w-xl space-y-4">{content}</div>
    </main>
  );
};
