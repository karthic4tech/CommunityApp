import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { LanguageService } from '../core/services/language.service';
import { AdminReviewService } from '../core/services/admin-review.service';

@Component({
  selector: 'app-admin-dashboard',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="admin-page container-xl" aria-labelledby="admin-title">
      <header class="admin-header">
        <div>
          <p class="eyebrow">{{ i18n.language() === 'ta' ? 'நிர்வாகம்' : 'ADMINISTRATION' }}</p>
          <h1 id="admin-title">{{ i18n.language() === 'ta' ? 'நிர்வாக பலகை' : 'Admin dashboard' }}</h1>
          <p class="intro">{{ i18n.language() === 'ta' ? 'CDM360 சேவை அடைவைக் கண்காணிக்கவும்.' : 'Manage the CDM360 service directory.' }}</p>
        </div>
        <button type="button" class="btn btn-primary sign-out" (click)="signOut()">{{ i18n.language() === 'ta' ? 'வெளியேறு' : 'Sign out' }}</button>
      </header>

      <div class="admin-grid row g-3">
        <article class="card col-12 col-md-6 review-card">
          <h2>{{ i18n.language() === 'ta' ? 'சமர்ப்பிப்பு மதிப்பாய்வு' : 'Listing review' }}</h2>
          @if (pendingReviewCount() > 0) {
            <p class="review-alert" role="status"><i class="bi bi-bell-fill" aria-hidden="true"></i> {{ pendingReviewCount() }} {{ pendingReviewCount() === 1 ? 'listing' : 'listings' }} awaiting review</p>
          } @else if (pendingReviewCount() === 0) {
            <p class="review-clear" role="status"><i class="bi bi-check-circle" aria-hidden="true"></i> No listings awaiting review</p>
          }
          <p>{{ i18n.language() === 'ta' ? 'சமூக சேவை சமர்ப்பிப்புகளை சரிபார்த்து வெளியிடவும்.' : 'Review, request changes, reject and publish community service submissions.' }}</p>
          <a routerLink="/admin/listings/review">{{ i18n.language() === 'ta' ? 'மதிப்பாய்வு வரிசையைத் திறக்கவும்' : 'Open review queue' }}</a>
        </article>
        <article class="card col-12 col-md-6">
          <h2>{{ i18n.language() === 'ta' ? 'சொத்து நிர்வாகம்' : 'Property management' }}</h2>
          <p>{{ i18n.language() === 'ta' ? 'சொத்து பட்டியல்களை மதிப்பாய்வு செய்து, ஒப்புதல் அல்லது நிராகரிப்பு வழங்கவும்.' : 'Review property submissions, approve or reject listings, and manage availability.' }}</p>
          <a routerLink="/admin/properties">{{ i18n.language() === 'ta' ? 'சொத்துகளை நிர்வகிக்கவும்' : 'Manage properties' }}</a>
        </article>
        <article class="card col-12 col-md-6">
          <h2>Job posting review</h2>
          <p>Review community job posts and approve, request changes or reject submissions.</p>
          <a routerLink="/admin/jobs/review">Open job review queue</a>
        </article>
        <article class="card col-12 col-md-6 import-card">
          <h2>{{ i18n.language() === 'ta' ? 'சேவைகளை மொத்தமாக இறக்குமதி செய்க' : 'Bulk service import' }}</h2>
          <p>{{ i18n.language() === 'ta' ? 'CSV அல்லது Excel கோப்பிலிருந்து சேவைகளைச் சேர்த்து மதிப்பாய்வுக்கு அனுப்பவும்.' : 'Add multiple services from a CSV or Excel file and submit them for review.' }}</p>
          <a routerLink="/admin/services/import"><i class="bi bi-file-earmark-spreadsheet" aria-hidden="true"></i> {{ i18n.language() === 'ta' ? 'சேவைகளை இறக்குமதி செய்க' : 'Import Services' }}</a>
        </article>
        <article class="card col-12 col-md-6"><h2>User Management</h2><p>Review registered members, providers and mobile verification status.</p><a routerLink="/admin/users">Manage users</a></article>
        <article class="card col-12 col-md-6">
          <h2>{{ i18n.language() === 'ta' ? 'உங்கள் அணுகல்' : 'Your access' }}</h2>
          <p>{{ auth.user()?.email }}</p>
          <p class="verified"><i class="bi bi-patch-check-fill" aria-hidden="true"></i> {{ i18n.language() === 'ta' ? 'நிர்வாகி சரிபார்க்கப்பட்டது' : 'Administrator verified' }}</p>
          <ul>
            @for (role of auth.roles(); track role) { <li>{{ role }}</li> }
          </ul>
        </article>
        <article class="card col-12 col-md-6">
          <h2>{{ i18n.language() === 'ta' ? 'உதவி மையம்' : 'Help Center' }}</h2>
          <p>{{ i18n.language() === 'ta' ? 'இருமொழி FAQ மற்றும் வழிகாட்டிகளை நிர்வகிக்கவும்.' : 'Create and publish bilingual FAQs and user guides.' }}</p>
          <a routerLink="/admin/help">{{ i18n.language() === 'ta' ? 'உதவியை நிர்வகிக்கவும்' : 'Manage Help Center' }}</a>
        </article>
        <article class="card col-12 col-md-6">
          <h2>{{ i18n.language() === 'ta' ? 'சிதம்பரம் இன்று செய்திகள்' : 'Chidambaram Today news' }}</h2>
          <p>{{ i18n.language() === 'ta' ? 'உள்ளூர் செய்திகளை உருவாக்கி, திருத்தி, தலையங்கப் பணிகளை நிர்வகிக்கவும்.' : 'Create and edit local news stories, manage editorial workflows and news categories.' }}</p>
          <a routerLink="/admin/news">{{ i18n.language() === 'ta' ? 'செய்திகளை நிர்வகிக்கவும்' : 'Open news editorial desk' }}</a>
          <a class="news-videos-link" routerLink="/admin/news/videos">{{ i18n.language() === 'ta' ? 'செய்தி காணொளிகள்' : 'News Videos' }}</a>
        </article>
        <article class="card col-12 col-md-6">
          <h2>{{ i18n.language() === 'ta' ? 'சேவை அடைவு' : 'Service directory' }}</h2>
          <p>{{ i18n.language() === 'ta' ? 'வழங்குநர்கள், சேவைகள் மற்றும் வகைகளை நிர்வகிக்கும் கருவிகள் இங்கே சேர்க்கப்படும்.' : 'Directory management tools for providers, listings and categories can be added here.' }}</p>
          <a routerLink="/services">{{ i18n.language() === 'ta' ? 'பொது அடைவைக் காண்க' : 'View public directory' }}</a>
        </article>
        <article class="card col-12 col-md-6">
          <h2>{{ i18n.language() === 'ta' ? 'வகை நிர்வாகம்' : 'Category management' }}</h2>
          <p>{{ i18n.language() === 'ta' ? 'சேவை வகைகள் மற்றும் உட்பிரிவுகளை உருவாக்கி, திருத்தி, செயல்படுத்தவும்.' : 'Create, edit, activate and deactivate service categories and subcategories.' }}</p>
          <a routerLink="/admin/categories">{{ i18n.language() === 'ta' ? 'வகைகளை நிர்வகிக்கவும்' : 'Manage categories' }}</a>
        </article>
        <article class="card col-12 col-md-6">
          <h2>{{ i18n.language() === 'ta' ? 'படங்கள்' : 'Media management' }}</h2>
          <p>{{ i18n.language() === 'ta' ? 'பதிவேற்றப்பட்ட படங்கள், புள்ளியியல் மற்றும் சேமிப்பக பராமரிப்பை நிர்வகிக்கவும்.' : 'Review upload stats, preview files and remove media.' }}</p>
          <a routerLink="/admin/media">{{ i18n.language() === 'ta' ? 'பட நிர்வாகம்' : 'Open media management' }}</a>
        </article>
        <article class="card col-12 col-md-6">
          <h2>{{ i18n.language() === 'ta' ? 'அத்தியாவசிய சேவைகள்' : 'Essential Services Management' }}</h2>
          <p>{{ i18n.language() === 'ta' ? 'அத்தியாவசிய வகைகள், முகப்புப் பக்கக் குறுக்குவழிகள் மற்றும் வரிசையை நிர்வகிக்கவும்.' : 'Curate priority categories, emergency flags and homepage shortcuts.' }}</p>
          <a routerLink="/admin/essential-services">{{ i18n.language() === 'ta' ? 'அத்தியாவசிய சேவைகளை நிர்வகி' : 'Manage Essential Services' }}</a>
        </article>
        <article class="card col-12 col-md-6">
          <h2>Contact requests</h2>
          <p>Read messages submitted through the public Contact Us form and remove requests that have been handled.</p>
          <a routerLink="/admin/contact-requests">View contact requests</a>
        </article>
        <article class="card col-12 col-md-6">
          <h2>Instant service requests</h2>
          <p>Review service enquiries submitted by customers and check their status.</p>
          <a routerLink="/admin/service-requests">View service requests</a>
        </article>
        <article class="card col-12 col-md-6">
          <h2>Marketplace</h2>
          <p>Moderate product advertisements and reports, and manage the local marketplace catalogue.</p>
          <a routerLink="/admin/marketplace">Manage marketplace</a>
        </article>
        <article class="card col-12 col-md-6">
          <h2>Marketplace moderation</h2>
          <p>Review local product listings and reports, and manage marketplace categories and settings.</p>
          <a routerLink="/admin/marketplace">Open marketplace administration</a>
        </article>
        <article class="card col-12 col-md-6">
          <h2>{{ i18n.language() === 'ta' ? 'உள்ளூர் பிராண்டுகள்' : 'Local brands' }}</h2>
          <p>{{ i18n.language() === 'ta' ? 'முகப்புப் பக்கத்தில் இடம்பெறும் சரிபார்க்கப்பட்ட வணிகங்களையும் அவற்றின் வரிசையையும் நிர்வகிக்கவும்.' : 'Feature verified businesses on the homepage and set their display order.' }}</p>
          <a routerLink="/admin/local-brands">{{ i18n.language() === 'ta' ? 'பிராண்டுகளை நிர்வகி' : 'Manage local brands' }}</a>
        </article>
        <article class="card col-12 col-md-6">
          <h2>{{ i18n.language() === 'ta' ? 'விடுதி மதிப்பீடுகள்' : 'Lodge reviews' }}</h2>
          <p>{{ i18n.language() === 'ta' ? 'விருந்தினர் மதிப்பீடுகளையும் புகார்களையும் பரிசீலிக்கவும்.' : 'Review guest ratings and reported lodge reviews.' }}</p>
          <a routerLink="/admin/lodge-reviews">{{ i18n.language() === 'ta' ? 'மதிப்பீடுகளை நிர்வகிக்கவும்' : 'Manage lodge reviews' }}</a>
        </article>
        <article class="card col-12 col-md-6">
          <h2>Hotel &amp; homestay enquiries</h2>
          <p>View guest questions about room availability and booking, and track responses.</p>
          <a routerLink="/admin/lodging-inquiries">View lodging enquiries</a>
        </article>
      </div>
    </section>
  `,
  styles: `
    :host { display:block; padding-block:2rem; }
     .admin-page { width:100%; max-width:var(--cdm-content-width); margin:0 auto; }
     .admin-header { display:flex; align-items:flex-start; justify-content:space-between; gap:1rem; padding:clamp(1.5rem,4vw,2.5rem); border-radius:var(--cdm-radius-xl); background:var(--cdm-green-soft); border:1px solid var(--cdm-border); }
    .eyebrow { margin:0 0 .35rem; color:var(--cdm-muted); font-size:.72rem; font-weight:800; letter-spacing:.12em; }
     h1 { margin:0; color:var(--cdm-navy-deep); font-size:clamp(1.7rem,4vw,2.5rem); }
     h2 { color:var(--cdm-navy-deep); font-size:1.1rem; }
    .intro, .card p { color:var(--cdm-muted); line-height:1.8; }
     .sign-out { flex:none; }
     .admin-grid { align-items:stretch; }
     .card { padding:1.25rem; border:1px solid var(--cdm-border); border-radius:var(--cdm-radius-lg); background:white; }
    .card a { display:inline-flex; align-items:center; min-height:44px; color:var(--cdm-royal-blue); }
     .verified { color:var(--cdm-royal-blue) !important; font-weight:700; }
     .review-alert,.review-clear { display:flex; align-items:center; gap:.45rem; margin:.45rem 0!important; font-weight:800; }
     .review-alert { color:#a33b20!important; }
     .review-clear { color:#087f6c!important; }
    ul { padding-left:1.25rem; color:var(--cdm-muted); line-height:1.8; }
    :is(a,button):focus-visible { outline:3px solid var(--cdm-royal-blue); outline-offset:3px; }
     @media (max-width:650px) { .admin-header { flex-direction:column; } }
  `,
})
export class AdminDashboardComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly i18n = inject(LanguageService);
  private readonly reviews = inject(AdminReviewService);
  private readonly router = inject(Router);
  protected readonly pendingReviewCount = signal(-1);

  ngOnInit(): void { void this.loadPendingReviewCount(); }

  private async loadPendingReviewCount(): Promise<void> {
    try { this.pendingReviewCount.set(await this.reviews.pendingCount()); }
    catch { this.pendingReviewCount.set(-1); }
  }

  protected async signOut(): Promise<void> {
    try {
      await this.auth.signOut();
    } catch {
      // The local session is still cleared when the network is unavailable.
    } finally {
      await this.router.navigateByUrl('/admin/login', { replaceUrl: true });
    }
  }
}
