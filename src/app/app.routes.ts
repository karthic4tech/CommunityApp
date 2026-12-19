import { Routes } from '@angular/router';
import { adminGuard } from './core/auth/admin.guard';
import { userGuard } from './core/auth/user.guard';
import { serviceCategorySlugGuard } from './services/service-category-slug.guard';
import { serviceListingSlugGuard } from './services/service-listing-slug.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./home/home.component').then((m) => m.HomeComponent),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./community-hub/community-hub.component').then((m) => m.CommunityHubComponent),
      },
      { path: 'beta', redirectTo: '', pathMatch: 'full' },
      {
        path: 'admin/login',
        loadComponent: () =>
          import('./admin/admin-login.component').then((m) => m.AdminLoginComponent),
      },
      {
        path: 'admin/categories/new',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./admin/admin-category-form.component').then((m) => m.AdminCategoryFormComponent),
      },
      {
        path: 'admin/categories/:id/edit',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./admin/admin-category-form.component').then((m) => m.AdminCategoryFormComponent),
      },
      {
        path: 'admin/essential-services',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./admin/admin-essential-services.component').then(
            (m) => m.AdminEssentialServicesComponent,
          ),
      },
      {
        path: 'admin/contact-requests',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./admin/admin-contact-requests.component').then(
            (m) => m.AdminContactRequestsComponent,
          ),
      },
      {
        path: 'admin/offers',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./offers/offers.component').then((m) => m.AdminOffersComponent),
      },
      {
        path: 'admin/marketplace',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./marketplace/marketplace-admin.component').then(
            (m) => m.MarketplaceAdminComponent,
          ),
      },
      {
        path: 'admin/categories',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./admin/admin-category-management.component').then(
            (m) => m.AdminCategoryManagementComponent,
          ),
      },
      {
        path: 'admin/local-brands',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./admin/admin-local-brands.component').then((m) => m.AdminLocalBrandsComponent),
      },
      {
        path: 'admin/listings/review',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./admin/admin-review.component').then((m) => m.AdminReviewComponent),
      },
      {
        path: 'admin/jobs/review',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./admin/admin-job-review.component').then((m) => m.AdminJobReviewComponent),
      },
      {
        path: 'admin/services/import',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./admin/admin-service-import.component').then(
            (m) => m.AdminServiceImportComponent,
          ),
      },
      {
        path: 'admin/lodge-reviews',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./admin/admin-lodge-reviews.component').then((m) => m.AdminLodgeReviewsComponent),
      },
      {
        path: 'admin/lodging-inquiries',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./admin/admin-lodging-inquiries.component').then(
            (m) => m.AdminLodgingInquiriesComponent,
          ),
      },
      {
        path: 'admin/media',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./admin/admin-media.component').then((m) => m.AdminMediaComponent),
      },
      {
        path: 'admin/help',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./admin/admin-help.component').then((m) => m.AdminHelpComponent),
      },
      {
        path: 'admin/users/:id',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./admin/admin-user-detail.component').then((m) => m.AdminUserDetailComponent),
      },
      {
        path: 'admin/users',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./admin/admin-users.component').then((m) => m.AdminUsersComponent),
      },
      {
        path: 'admin/service-requests',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./admin/admin-service-requests.component').then(
            (m) => m.AdminServiceRequestsComponent,
          ),
      },
      {
        path: 'admin',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./admin/admin-dashboard.component').then((m) => m.AdminDashboardComponent),
      },
      {
        path: 'auth/sign-up',
        loadComponent: () =>
          import('./auth/auth-sign-up.component').then((m) => m.AuthSignUpComponent),
      },
      {
        path: 'auth/sign-in',
        loadComponent: () =>
          import('./auth/auth-sign-in.component').then((m) => m.AuthSignInComponent),
      },
      {
        path: 'auth/callback',
        loadComponent: () =>
          import('./auth/auth-callback.component').then((m) => m.AuthCallbackComponent),
      },
      {
        path: 'auth/verify-email',
        loadComponent: () =>
          import('./auth/auth-verify-email.component').then((m) => m.AuthVerifyEmailComponent),
      },
      {
        path: 'auth/forgot-password',
        loadComponent: () =>
          import('./auth/auth-forgot-password.component').then(
            (m) => m.AuthForgotPasswordComponent,
          ),
      },
      {
        path: 'auth/reset-password',
        loadComponent: () =>
          import('./auth/auth-reset-password.component').then((m) => m.AuthResetPasswordComponent),
      },
      {
        path: 'account',
        canActivate: [userGuard],
        loadComponent: () => import('./account/account.component').then((m) => m.AccountComponent),
      },
      { path: 'community-hub', redirectTo: '/', pathMatch: 'full' },
      {
        path: 'my-submissions',
        canActivate: [userGuard],
        loadComponent: () =>
          import('./services/my-submissions.component').then((m) => m.MySubmissionsComponent),
      },
      {
        path: 'my-lodging-inquiries',
        canActivate: [userGuard],
        loadComponent: () =>
          import('./services/my-lodging-inquiries.component').then(
            (m) => m.MyLodgingInquiriesComponent,
          ),
      },
      {
        path: 'instant-services',
        loadComponent: () =>
          import('./instant-services/instant-services.component').then(
            (m) => m.InstantServicesComponent,
          ),
      },
      {
        path: 'my-service-requests',
        canActivate: [userGuard],
        loadComponent: () =>
          import('./instant-services/instant-services.component').then(
            (m) => m.MyServiceRequestsComponent,
          ),
      },
      {
        path: 'provider/service-requests',
        canActivate: [userGuard],
        loadComponent: () =>
          import('./instant-services/instant-services.component').then(
            (m) => m.ProviderServiceRequestsComponent,
          ),
      },
      {
        path: 'offers',
        loadComponent: () => import('./offers/offers.component').then((m) => m.OffersComponent),
      },
      {
        path: 'business/offers',
        canActivate: [userGuard],
        loadComponent: () =>
          import('./offers/offers.component').then((m) => m.BusinessOffersComponent),
      },
      {
        path: 'services/submit/:id',
        canActivate: [userGuard],
        loadComponent: () =>
          import('./services/submit-service.component').then((m) => m.SubmitServiceComponent),
      },
      {
        path: 'services/submit',
        canActivate: [userGuard],
        loadComponent: () =>
          import('./services/submit-service.component').then((m) => m.SubmitServiceComponent),
      },
      {
        path: 'jobs',
        pathMatch: 'full',
        loadComponent: () => import('./jobs/jobs-page.component').then((m) => m.JobsPageComponent),
      },
      {
        path: 'jobs/submit',
        canActivate: [userGuard],
        loadComponent: () =>
          import('./jobs/submit-job.component').then((m) => m.SubmitJobComponent),
      },
      {
        path: 'jobs/:id',
        loadComponent: () =>
          import('./jobs/job-detail.component').then((m) => m.JobDetailComponent),
      },
      {
        path: 'services',
        loadComponent: () =>
          import('./services/services.component').then((m) => m.AllServicesComponent),
      },
      {
        path: 'businesses',
        loadComponent: () =>
          import('./services/business-directory.component').then(
            (m) => m.BusinessDirectoryComponent,
          ),
      },
      {
        path: 'marketplace',
        pathMatch: 'full',
        loadComponent: () =>
          import('./marketplace/marketplace-home.component').then(
            (m) => m.MarketplaceHomeComponent,
          ),
      },
      {
        path: 'properties',
        pathMatch: 'full',
        loadComponent: () =>
          import('./properties/property-list.component').then((m) => m.PropertyListComponent),
      },
      {
        path: 'properties/post',
        canActivate: [userGuard],
        loadComponent: () =>
          import('./properties/property-post.component').then((m) => m.PropertyPostComponent),
      },
      {
        path: 'properties/edit/:id',
        canActivate: [userGuard],
        loadComponent: () =>
          import('./properties/property-edit.component').then((m) => m.PropertyEditComponent),
      },
      {
        path: 'properties/details/:slug',
        loadComponent: () =>
          import('./properties/property-details.component').then((m) => m.PropertyDetailsComponent),
      },
      {
        path: 'admin/properties',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./properties/property-admin.component').then((m) => m.PropertyAdminComponent),
      },
      {
        path: 'admin/news/videos',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./news/admin-news-videos.component').then((m) => m.AdminNewsVideosComponent),
      },
      {
        path: 'admin/news/videos/new',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./news/admin-news-video-editor.component').then(
            (m) => m.AdminNewsVideoEditorComponent,
          ),
      },
      {
        path: 'admin/news/videos/:id/preview',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./news/admin-news-video-preview.component').then(
            (m) => m.AdminNewsVideoPreviewComponent,
          ),
      },
      {
        path: 'admin/news/videos/:id/edit',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./news/admin-news-video-editor.component').then(
            (m) => m.AdminNewsVideoEditorComponent,
          ),
      },
      {
        path: 'admin/news',
        canActivate: [userGuard],
        loadComponent: () =>
          import('./news/admin-news-list.component').then((m) => m.AdminNewsListComponent),
      },
      {
        path: 'admin/news/new',
        canActivate: [userGuard],
        loadComponent: () =>
          import('./news/admin-news-editor.component').then((m) => m.AdminNewsEditorComponent),
      },
      {
        path: 'admin/news/categories',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./news/admin-news-categories.component').then(
            (m) => m.AdminNewsCategoriesComponent,
          ),
      },
      {
        path: 'admin/news/:id/edit',
        canActivate: [userGuard],
        loadComponent: () =>
          import('./news/admin-news-editor.component').then((m) => m.AdminNewsEditorComponent),
      },
      {
        path: 'news/videos/:slug',
        loadComponent: () =>
          import('./news/news-video-detail.component').then((m) => m.NewsVideoDetailComponent),
      },
      {
        path: 'news/videos',
        pathMatch: 'full',
        loadComponent: () =>
          import('./news/news-videos.component').then((m) => m.NewsVideosComponent),
      },
      {
        path: 'news/category/:slug',
        loadComponent: () =>
          import('./news/news-category.component').then((m) => m.NewsCategoryComponent),
      },
      {
        path: 'news/:slug',
        loadComponent: () =>
          import('./news/news-article.component').then((m) => m.NewsArticleComponent),
      },
      {
        path: 'news',
        pathMatch: 'full',
        loadComponent: () => import('./news/news-home.component').then((m) => m.NewsHomeComponent),
      },
      {
        path: 'marketplace/sell',
        canActivate: [userGuard],
        loadComponent: () =>
          import('./marketplace/marketplace-sell.component').then(
            (m) => m.MarketplaceSellComponent,
          ),
      },
      {
        path: 'marketplace/edit/:id',
        canActivate: [userGuard],
        loadComponent: () =>
          import('./marketplace/marketplace-edit.component').then(
            (m) => m.MarketplaceEditComponent,
          ),
      },
      {
        path: 'marketplace/my-listings',
        canActivate: [userGuard],
        loadComponent: () =>
          import('./marketplace/my-marketplace-listings.component').then(
            (m) => m.MyMarketplaceListingsComponent,
          ),
      },
      {
        path: 'marketplace/favourites',
        canActivate: [userGuard],
        loadComponent: () =>
          import('./marketplace/marketplace-favourites.component').then(
            (m) => m.MarketplaceFavouritesComponent,
          ),
      },
      {
        path: 'marketplace/my-enquiries',
        canActivate: [userGuard],
        loadComponent: () =>
          import('./marketplace/marketplace-enquiries.component').then(
            (m) => m.MarketplaceEnquiriesComponent,
          ),
      },
      {
        path: 'marketplace/item/:id/:slug',
        loadComponent: () =>
          import('./marketplace/marketplace-item-detail.component').then(
            (m) => m.MarketplaceItemDetailComponent,
          ),
      },
      {
        path: 'marketplace/category/:slug',
        loadComponent: () =>
          import('./marketplace/marketplace-category.component').then(
            (m) => m.MarketplaceCategoryComponent,
          ),
      },
      {
        path: 'service-search',
        loadComponent: () =>
          import('./services/ai-service-search/ai-service-search.component').then(
            (m) => m.AiServiceSearchComponent,
          ),
      },
      {
        path: 'help',
        pathMatch: 'full',
        loadComponent: () =>
          import('./help/help-center.component').then((m) => m.HelpCenterComponent),
      },
      {
        path: 'help/:slug',
        loadComponent: () =>
          import('./help/help-article.component').then((m) => m.HelpArticleComponent),
      },
      {
        path: 'essential-services',
        loadComponent: () =>
          import('./services/essential-services.component').then(
            (m) => m.EssentialServicesComponent,
          ),
      },
      {
        path: 'tourism',
        loadComponent: () => import('./tourism/tourism.component').then((m) => m.TourismComponent),
      },
      {
        path: 'tourism/:slug',
        loadComponent: () =>
          import('./tourism/tourism-guide.component').then((m) => m.TourismGuideComponent),
      },
      {
        path: 'services/category/:slug',
        loadComponent: () =>
          import('./services/service-category-page.component').then(
            (m) => m.ServiceCategoryComponent,
          ),
      },
      {
        path: 'services/:categorySlug/:subcategorySlug',
        loadComponent: () =>
          import('./services/service-listings-page.component').then(
            (m) => m.ServiceListingsPageComponent,
          ),
      },
      {
        path: 'services/:categorySlug',
        canMatch: [serviceCategorySlugGuard],
        loadComponent: () =>
          import('./services/service-category-page.component').then(
            (m) => m.ServiceCategoryComponent,
          ),
      },
      {
        path: 'services/:slug',
        canMatch: [serviceListingSlugGuard],
        loadComponent: () =>
          import('./services/provider-detail/provider-detail.component').then(
            (m) => m.ServiceDetailComponent,
          ),
      },
      {
        path: 'services/:categorySlug',
        loadComponent: () =>
          import('./services/service-category-page.component').then(
            (m) => m.ServiceCategoryComponent,
          ),
      },
      {
        path: 'providers/:id',
        loadComponent: () =>
          import('./services/provider-detail/provider-detail.component').then(
            (m) => m.ServiceDetailComponent,
          ),
      },
      {
        path: '**',
        loadComponent: () =>
          import('./not-found/not-found.component').then((m) => m.NotFoundComponent),
      },
    ],
  },
];
