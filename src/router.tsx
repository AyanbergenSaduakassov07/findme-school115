import { createRootRoute, createRoute, createRouter, lazyRouteComponent, Outlet } from '@tanstack/react-router';
import { z } from 'zod';
import { COLORS } from '@shared/constants';
import { PublicLayout } from '@/components/Layout';
import CatalogPage from '@/pages/Catalog';
import HomePage from '@/pages/Home';
import { AboutPage, ErrorPage, NotFoundPage, PointPage, PrivacyPage } from '@/pages/Info';
import ItemPage from '@/pages/Item';
import { ReportFoundPage, ReportLostPage } from '@/pages/Report';
import { TagScanPage, TagsPage } from '@/pages/Tags';
import TrackPage from '@/pages/Track';

const optStr = (max: number) => z.string().trim().max(max).optional().catch(undefined);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined);

const catalogSearch = z.object({
  q: optStr(100),
  category: optStr(40),
  color: z.enum(COLORS).optional().catch(undefined),
  location: optStr(40),
  from: isoDate,
  to: isoDate,
  sort: z.literal('oldest').optional().catch(undefined),
  photo: z.literal(1).optional().catch(undefined),
});
const foundSearch = z.object({ tag: z.string().regex(/^[0-9A-Z]{10}$/).optional().catch(undefined) });

const rootRoute = createRootRoute({ component: Outlet, notFoundComponent: NotFoundPage });
const publicRoute = createRoute({ getParentRoute: () => rootRoute, id: 'public', component: PublicLayout });

// Routes must be separate consts: inline createRoute calls inside addChildren widen `path` to string.
const homeRoute = createRoute({ getParentRoute: () => publicRoute, path: '/', component: HomePage });
const catalogRoute = createRoute({ getParentRoute: () => publicRoute, path: '/catalog', component: CatalogPage, validateSearch: catalogSearch });
const itemRoute = createRoute({ getParentRoute: () => publicRoute, path: '/items/$code', component: ItemPage });
const reportLostRoute = createRoute({ getParentRoute: () => publicRoute, path: '/report/lost', component: ReportLostPage });
const reportFoundRoute = createRoute({ getParentRoute: () => publicRoute, path: '/report/found', component: ReportFoundPage, validateSearch: foundSearch });
const claimRoute = createRoute({ getParentRoute: () => publicRoute, path: '/claim/$code', component: lazyRouteComponent(() => import('@/pages/Claim')) });
const trackRoute = createRoute({ getParentRoute: () => publicRoute, path: '/track', component: TrackPage });
const assistantRoute = createRoute({ getParentRoute: () => publicRoute, path: '/assistant', component: lazyRouteComponent(() => import('@/pages/Assistant')) });
const pointRoute = createRoute({ getParentRoute: () => publicRoute, path: '/point', component: PointPage });
const tagsRoute = createRoute({ getParentRoute: () => publicRoute, path: '/tags', component: TagsPage });
const tagScanRoute = createRoute({ getParentRoute: () => publicRoute, path: '/tag/$id', component: TagScanPage });
const impactRoute = createRoute({ getParentRoute: () => publicRoute, path: '/impact', component: lazyRouteComponent(() => import('@/pages/Impact')) });
const aboutRoute = createRoute({ getParentRoute: () => publicRoute, path: '/about', component: AboutPage });
const privacyRoute = createRoute({ getParentRoute: () => publicRoute, path: '/privacy', component: PrivacyPage });
const adminRoute = createRoute({ getParentRoute: () => rootRoute, path: '/admin', component: lazyRouteComponent(() => import('@/admin/AdminApp')) });

const routeTree = rootRoute.addChildren([
  publicRoute.addChildren([homeRoute, catalogRoute, itemRoute, reportLostRoute, reportFoundRoute, claimRoute, trackRoute, assistantRoute, pointRoute, tagsRoute, tagScanRoute, impactRoute, aboutRoute, privacyRoute]),
  adminRoute,
]);

export const router = createRouter({ routeTree, scrollRestoration: true, defaultPreload: 'intent', defaultErrorComponent: ErrorPage });

declare module '@tanstack/react-router' {
  interface Register { router: typeof router }
}
