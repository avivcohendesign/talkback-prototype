# 3. Sign in with Google

Talkback already calls Supabase Auth for Google sign-in and handles the return
at `/auth/callback`. Enable the provider in the Supabase project before testing
it. No change to the Worker or browser authentication flow is required.

## Google Cloud

1. Open [Google Cloud Console](https://console.cloud.google.com) and select an
   existing project for Talkback or create one.
2. Open **Google Auth Platform**. Configure **Branding** and **Audience**. For a
   limited external test, keep the app in **Testing** and add the intended
   Google accounts as test users.
3. Under **Clients**, create an OAuth client of type **Web application**. Add
   the development origin `http://localhost:3000` while testing locally and the
   deployed HTTPS origin when configuring the deployed app.
4. Under **Authorized redirect URIs**, paste the exact callback URL shown by
   Supabase on its Google provider settings page. With the default hosted
   domain, it is `https://<project-ref>.supabase.co/auth/v1/callback`.
5. Keep the generated OAuth Client ID and Client Secret for the next step.

## Supabase

1. Open **Authentication → Sign In / Providers → Google**. Enable the provider
   and enter the Client ID and Client Secret. Supabase exchanges the code with
   Google. Keep the Client Secret in Supabase.
2. Open **Authentication → URL Configuration**. Add the exact application
   callbacks to **Redirect URLs**:
   - Local: `http://localhost:3000/auth/callback`
   - Deployed: `https://<deployed-host>/auth/callback`. Use the actual HTTPS
     origin shown in Cloudflare for the deployed Worker.
3. Verify **Site URL** is the intended default app origin. The same application
   callback allowlist is used for email confirmation links.

## Email and JWT settings

Enable email confirmation before opening registration. Verify the email
provider, delivery limits and the confirmation callback using existing test
accounts or a disposable project. Use the exact callbacks above and a Site URL
matching the deployed origin. Use a short access-token lifetime appropriate for
the project's session policy and verify its value. A locally signed-out access
JWT can still verify until expiry. Use asymmetric signing and confirm the
expected issuer, authenticated audience and JWKS.

Keep table RLS enabled with no direct browser access. Verify that anon and
authenticated roles cannot read application tables or call administrative RPCs.

The baseline retains the previously verified browser OAuth flow. PKCE changes
email confirmation token exchange and relies on a verifier surviving across
redirects. Validate email links opened on another device, OAuth return and
session recovery before switching.

## Verify

Open [local sign-in](http://localhost:3000/signin) in a full browser. Select
Google, choose an allowed test account and check that you return to Talkback.
Open [My area](http://localhost:3000/mine), check that it shows your email and
loads your activity, refresh, and then sign out. The area should then invite you
to sign in.

If Google reports `redirect_uri_mismatch`, compare the Google Cloud redirect
with the callback on the Supabase Google provider screen. If you land on the
wrong site after returning from Supabase, check the exact application callback
in Supabase's Redirect URLs and check the default Site URL.

[Supabase Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
· [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
