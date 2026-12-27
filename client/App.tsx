import { DirectionProvider } from "@base-ui/react/direction-provider";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router";
import { Spinner, ToastProvider, TooltipProvider } from "./components";
import { AuthProvider, RequireAuth } from "./lib/auth";
import { DIRECTION, SHOW_DEMOS } from "./lib/config";
import { Layout } from "./pages/Layout";

// One line per page. Each page is downloaded the first time someone visits
// it, so adding pages never slows down the rest of the app.
const FeedPage = lazy(() => import("./pages/feed/FeedPage"));
const DevStatusPage = import.meta.env.DEV
  ? lazy(() => import("./pages/DevStatusPage"))
  : null;
const CommitteesPage = lazy(() => import("./pages/committees/CommitteesPage"));
const CommitteeDetailPage = lazy(
  () => import("./pages/committees/CommitteeDetailPage"),
);
const SessionDetailPage = lazy(
  () => import("./pages/sessions/SessionDetailPage"),
);
const SessionReportPage = lazy(
  () => import("./pages/report/SessionReportPage"),
);
const MinePage = lazy(() => import("./pages/mine/MinePage"));
const MyTalkbacksPage = lazy(() => import("./pages/mine/MyTalkbacksPage"));
const OnboardingPage = lazy(() => import("./pages/onboarding/OnboardingPage"));
const SignInPage = lazy(() => import("./pages/signin/SignInPage"));
const AuthCallbackPage = lazy(() => import("./pages/auth/AuthCallbackPage"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));

const demoRoutes =
  import.meta.env.DEV && SHOW_DEMOS ? developmentRoutes() : null;

function developmentRoutes() {
  const DesignPage = lazy(() => import("./pages/design/DesignPage"));
  const ComponentsPage = lazy(
    () => import("./pages/components/ComponentsPage"),
  );
  const DemosPage = lazy(() => import("./pages/demos/DemosPage"));
  const BlankDemoPage = lazy(() => import("./pages/demos/BlankDemoPage"));
  const ElementsDemoPage = lazy(() => import("./pages/demos/ElementsDemoPage"));
  const VizDemoPage = lazy(() => import("./pages/demos/VizDemoPage"));
  return (
    <>
      <Route path="/design" element={<DesignPage />} />
      <Route path="/components" element={<ComponentsPage />} />
      <Route path="/demos" element={<DemosPage />} />
      <Route path="/demos/blank" element={<BlankDemoPage />} />
      <Route path="/demos/elements" element={<ElementsDemoPage />} />
      <Route path="/demos/viz" element={<VizDemoPage />} />
    </>
  );
}

// Holds the data fetched from the server, so two pages asking for the same
// thing only cause one request. See client/features/*/hooks.ts for how it's used.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Don't refetch everything the moment the user clicks back into the tab.
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

/**
 * The top of the browser app.
 *
 * The providers wrap everything, then the router picks a page based on the URL.
 * To add a page: make a file in client/pages/<section>/ that does
 * `export default function MyPage()`, add a lazy() line at the top of this
 * file, then a <Route> below. Put it inside <Route element={<RequireAuth />}>
 * (client/lib/auth.tsx) if you have to be logged in to see it.
 */
export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <DirectionProvider direction={DIRECTION}>
        <TooltipProvider>
          <ToastProvider>
            <BrowserRouter>
              <AuthProvider>
                {/* Shows a spinner while a page downloads. Pages inside
                <Layout> get their own, so the header stays put. */}
                <Suspense
                  fallback={
                    <main>
                      <Spinner />
                    </main>
                  }
                >
                  <Routes>
                    {/* Full-screen pages, without the header and footer. */}
                    <Route path="/signin" element={<SignInPage />} />
                    <Route
                      path="/auth/callback"
                      element={<AuthCallbackPage />}
                    />
                    {/* First-run onboarding (spec 15). A guest is sent to
                    sign in first. */}
                    <Route element={<RequireAuth />}>
                      <Route path="/onboarding" element={<OnboardingPage />} />
                    </Route>

                    {/* Everything in here gets the header and footer from
                    client/pages/Layout.tsx. */}
                    <Route element={<Layout />}>
                      {/* Public: browsing, explanations, talkbacks and the
                      report need no login (S-2). */}
                      <Route path="/" element={<FeedPage />} />
                      {DevStatusPage && (
                        <Route path="/dev/status" element={<DevStatusPage />} />
                      )}
                      <Route path="/committees" element={<CommitteesPage />} />
                      <Route
                        path="/committees/:id"
                        element={<CommitteeDetailPage />}
                      />
                      <Route
                        path="/sessions/:id"
                        element={<SessionDetailPage />}
                      />
                      <Route
                        path="/sessions/:id/report"
                        element={<SessionReportPage />}
                      />

                      {/* Guests get an invitation to sign in (spec 13). */}
                      <Route path="/mine" element={<MinePage />} />
                      <Route
                        path="/mine/talkbacks"
                        element={<MyTalkbacksPage />}
                      />

                      {demoRoutes}

                      <Route path="*" element={<NotFoundPage />} />
                    </Route>
                  </Routes>
                </Suspense>
              </AuthProvider>
            </BrowserRouter>
          </ToastProvider>
        </TooltipProvider>
      </DirectionProvider>
    </QueryClientProvider>
  );
}
