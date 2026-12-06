import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AnalyticsService } from '../core/services/analytics.service';
import { JobService, PublishedJob } from '../core/services/job.service';
import { LanguageService } from '../core/services/language.service';
import { SeoService } from '../core/services/seo.service';

@Component({
  selector: 'app-job-detail',
  imports: [DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="job-detail-page" aria-labelledby="job-detail-title" [attr.aria-busy]="loading()">
      <div class="job-detail-shell">
        <a class="back-link" routerLink="/jobs"><i class="bi bi-arrow-left" aria-hidden="true"></i>{{ i18n.language() === 'ta' ? 'அனைத்து வேலைகளுக்கும் திரும்பு' : 'Back to all jobs' }}</a>
        @if (loading()) {
          <p class="state" role="status">{{ i18n.language() === 'ta' ? 'வேலை விவரங்கள் ஏற்றப்படுகின்றன…' : 'Loading job details…' }}</p>
        } @else if (error()) {
          <section class="state" role="alert">
            <h1 id="job-detail-title">{{ i18n.language() === 'ta' ? 'வேலை விவரங்களை ஏற்ற முடியவில்லை' : 'Unable to load this job' }}</h1>
            <p>{{ i18n.language() === 'ta' ? 'மீண்டும் முயற்சிக்கவும் அல்லது அனைத்து வேலைகளையும் பார்க்கவும்.' : 'Please try again or return to all jobs.' }}</p>
            <button type="button" (click)="load()">{{ i18n.language() === 'ta' ? 'மீண்டும் முயற்சிக்கவும்' : 'Try again' }}</button>
          </section>
        } @else if (job(); as posting) {
          <article class="job-detail-card">
            <header class="job-header">
              <div>
                <p class="eyebrow">{{ i18n.language() === 'ta' ? 'உள்ளூர் வேலைவாய்ப்பு' : 'LOCAL OPPORTUNITY' }}</p>
                <h1 id="job-detail-title">{{ posting.title }}</h1>
                <p class="company">{{ posting.company_name }}</p>
              </div>
              <span class="job-category">{{ i18n.language() === 'ta' ? posting.job_categories.name_ta : posting.job_categories.name_en }}</span>
            </header>
            <p class="location"><i class="bi bi-geo-alt" aria-hidden="true"></i>{{ posting.location }}</p>
            @if (posting.published_at) { <p class="published-date">{{ i18n.language() === 'ta' ? 'வெளியிடப்பட்ட தேதி' : 'Published' }}: {{ posting.published_at | date:'mediumDate' }}</p> }
            <section class="description-section" aria-labelledby="description-title">
              <h2 id="description-title">{{ i18n.language() === 'ta' ? 'வேலை விவரம்' : 'Job description' }}</h2>
              <p class="description">{{ posting.description }}</p>
            </section>
            @if (posting.contact_phone || posting.contact_email) {
              <section class="contact-section" aria-labelledby="contact-title">
                <h2 id="contact-title">{{ i18n.language() === 'ta' ? 'விண்ணப்பிக்க தொடர்புகொள்ள' : 'Contact the employer' }}</h2>
                <div class="contacts">
                  @if (posting.contact_phone) {
                    <a [href]="'tel:' + posting.contact_phone" (click)="trackContact(posting, 'phone')"><i class="bi bi-telephone" aria-hidden="true"></i>{{ i18n.language() === 'ta' ? 'தொலைபேசியில் தொடர்புகொள்ள' : 'Call employer' }}</a>
                  }
                  @if (posting.contact_email) {
                    <a [href]="'mailto:' + posting.contact_email" (click)="trackContact(posting, 'email')"><i class="bi bi-envelope" aria-hidden="true"></i>{{ i18n.language() === 'ta' ? 'மின்னஞ்சல் அனுப்புக' : 'Email employer' }}</a>
                  }
                </div>
              </section>
            }
          </article>
        } @else {
          <section class="state" role="status">
            <h1 id="job-detail-title">{{ i18n.language() === 'ta' ? 'வேலை கிடைக்கவில்லை' : 'Job not found' }}</h1>
            <p>{{ i18n.language() === 'ta' ? 'இந்த வேலை தற்போது பொதுவில் கிடைக்கவில்லை.' : 'This job is not currently available to the public.' }}</p>
            <a routerLink="/jobs">{{ i18n.language() === 'ta' ? 'அனைத்து வேலைகளையும் காண்க' : 'Browse all jobs' }}</a>
          </section>
        }
      </div>
    </main>
  `,
  styles: `
    :host { display:block; min-width:0; color:var(--cdm-navy); background:var(--cdm-page); }
    * { box-sizing:border-box; }
    .job-detail-page { width:100%; min-height:55vh; padding:clamp(1rem,3vw,2rem) max(.9rem,calc((100vw - var(--cdm-content-width))/2) ) 3rem; }
    .job-detail-shell { width:min(100%,900px); margin:0 auto; }
    .back-link { display:inline-flex; align-items:center; gap:.45rem; min-height:44px; margin-bottom:.75rem; color:var(--cdm-royal-blue); font-weight:700; }
    .job-detail-card,.state { padding:clamp(1.1rem,3vw,2rem); border:1px solid var(--cdm-border); border-radius:16px; background:#fff; }
    .job-header { display:flex; align-items:flex-start; justify-content:space-between; gap:1rem; }
    .eyebrow { margin:0 0 .35rem; color:var(--cdm-royal-blue); font-size:.72rem; font-weight:800; letter-spacing:.12em; }
    h1 { margin:0; color:var(--cdm-navy); font-size:clamp(1.7rem,4vw,2.4rem); }
    h2 { color:var(--cdm-navy); font-size:1.15rem; }
    .company { margin:.35rem 0 0; color:var(--cdm-muted); font-size:1.05rem; font-weight:650; }
    .job-category { flex:none; padding:.3rem .6rem; border:1px solid var(--cdm-border); border-radius:999px; color:var(--cdm-royal-blue); background:var(--cdm-page); font-size:.8rem; }
    .location,.published-date { color:var(--cdm-muted); }
    .location { display:flex; align-items:center; gap:.4rem; margin:1rem 0 .25rem; }
    .published-date { margin:.25rem 0 1.5rem; font-size:.85rem; }
    .description-section { margin-top:1.5rem; }
    .description { margin:0; color:#53667d; line-height:1.75; white-space:pre-wrap; overflow-wrap:anywhere; }
    .contacts { display:flex; flex-wrap:wrap; gap:.6rem; }
    .contacts a { display:inline-flex; align-items:center; justify-content:center; gap:.45rem; min-height:44px; padding:.55rem .8rem; border:1px solid var(--cdm-btn-primary); border-radius:9px; color:#fff; background:var(--cdm-btn-primary); font-size:.84rem; font-weight:750; text-decoration:none; }
    .state { color:var(--cdm-muted); line-height:1.7; }
    .state a,.state button { display:inline-flex; align-items:center; min-height:44px; padding:.55rem .8rem; border:1px solid var(--cdm-btn-primary); border-radius:9px; color:#fff; background:var(--cdm-btn-primary); font:inherit; font-weight:700; }
    :is(a,button):focus-visible { outline:3px solid color-mix(in srgb,var(--cdm-btn-primary) 35%,transparent); outline-offset:3px; }
    @media(max-width:600px) { .job-header { flex-direction:column; }.job-category { order:-1; }.contacts { flex-direction:column; }.contacts a { width:100%; } }
  `,
})
export class JobDetailComponent implements OnInit {
  protected readonly i18n = inject(LanguageService);
  private readonly route = inject(ActivatedRoute);
  private readonly jobService = inject(JobService);
  private readonly seo = inject(SeoService);
  private readonly analytics = inject(AnalyticsService);
  protected readonly job = signal<PublishedJob | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);

  ngOnInit(): void { void this.load(); }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    try {
      const id = this.route.snapshot.paramMap.get('id') ?? '';
      const posting = await this.jobService.publishedJobById(id);
      this.job.set(posting);
      if (posting) {
        const language = this.i18n.language();
        this.seo.update({
          title: `${posting.title} at ${posting.company_name} | CDM 360 Jobs`,
          description: posting.description.slice(0, 300),
          path: `/jobs/${posting.id}`,
          language,
        });
        this.analytics.trackOnce('job_listing_view', posting.id, {
          public_job_id: posting.id,
          content_language: language,
        });
      }
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  protected trackContact(job: PublishedJob, method: 'phone' | 'email'): void {
    this.analytics.track('job_contact_click', {
      public_job_id: job.id,
      contact_method: method,
      content_language: this.i18n.language(),
    });
  }
}
