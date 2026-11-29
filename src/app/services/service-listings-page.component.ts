import { ChangeDetectionStrategy, Component, ElementRef, OnInit, afterRenderEffect, computed, effect, inject, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { ServiceCategory } from '../core/models/service-category';
import { findCategory } from '../core/models/service-listing';
import { LanguageService } from '../core/services/language.service';
import { ServiceCategoryService } from '../core/services/service-category.service';
import { ListingDirectoryComponent } from './listing-directory/listing-directory.component';
import { SeoService } from '../core/services/seo.service';
import { SEO_INDEXABLE_PATHS } from '../core/services/seo-indexable-paths.generated';

interface CategorySelection {
  parent: ServiceCategory;
  subcategory: ServiceCategory;
}

@Component({
  selector: 'app-service-listings-page',
  imports: [RouterLink, ListingDirectoryComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="service-listings-page container-xl">
      <nav class="breadcrumbs" [attr.aria-label]="i18n.language() === 'ta' ? 'வழித்தடம்' : 'Breadcrumb'">
        <a routerLink="/services">{{ i18n.language() === 'ta' ? 'சேவைகள்' : 'Services' }}</a>
        <span aria-hidden="true">/</span>
        @if (selection(); as selected) {
          <a [routerLink]="['/services', selected.parent.slug]">{{ i18n.language() === 'ta' ? selected.parent.nameTamil : selected.parent.nameEnglish }}</a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{{ i18n.language() === 'ta' ? selected.subcategory.nameTamil : selected.subcategory.nameEnglish }}</span>
        } @else {
          <span aria-current="page">{{ i18n.language() === 'ta' ? 'சேவை' : 'Service' }}</span>
        }
      </nav>
      <section aria-labelledby="listing-page-title" [attr.aria-busy]="categories.loading()">
      @if (categories.loading()) {
        <h1 #heading tabindex="-1" id="listing-page-title">{{ i18n.language() === 'ta' ? 'சேவைகள்' : 'Services' }}</h1>
        <p class="state" role="status">{{ i18n.text().loading }}</p>
      } @else if (categories.error()) {
        <h1 #heading tabindex="-1" id="listing-page-title">{{ i18n.language() === 'ta' ? 'சேவைகள்' : 'Services' }}</h1>
        <div class="state"><p role="alert">{{ i18n.text().error }}</p>
          <button type="button" (click)="categories.refresh()">{{ i18n.text().retry }}</button>
        </div>
      } @else if (selection(); as selected) {
        <header class="listing-page-heading">
          <div class="heading-copy">
            <p class="eyebrow">{{ i18n.language() === 'ta' ? 'உள்ளூர் சேவை' : 'LOCAL SERVICE CATEGORY' }}</p>
            <h1 #heading tabindex="-1" id="listing-page-title">{{ i18n.language() === 'ta' ? selected.subcategory.nameTamil : selected.subcategory.nameEnglish }}</h1>
            <p class="secondary" [lang]="i18n.secondaryLanguage()">{{ i18n.language() === 'ta' ? selected.subcategory.nameEnglish : selected.subcategory.nameTamil }}</p>
            @if (selected.subcategory.description) { <p class="description" [lang]="i18n.language()">{{ selected.subcategory.description }}</p> }
            @if (isAccommodationCategory()) {
              <div class="category-guidance">
                <p lang="en">Looking for hotels, lodges, rooms, or a place to stay in Chidambaram? Browse published local accommodation listings and contact each provider to confirm room types, rates, availability, and location. If you need a stay near Chidambaram Nataraja Temple, check the property’s distance directly with the provider. CDM 360 helps you find listings; it does not confirm bookings.</p>
                <p lang="ta">சிதம்பரத்தில் தங்கும் விடுதிகள், ஹோட்டல்கள் அல்லது அறைகளைத் தேடுகிறீர்களா? வெளியிடப்பட்ட உள்ளூர் தங்குமிடப் பட்டியல்களைப் பார்த்து, அறை வகை, கட்டணம், கிடைக்கும் நிலை மற்றும் இருப்பிடத்தை வழங்குநரிடம் உறுதிப்படுத்தவும். சிதம்பரம் நடராஜர் கோவிலுக்கு அருகிலுள்ள தங்குமிடத்தைத் தேடினால், கோவிலிலிருந்து உள்ள தூரத்தை வழங்குநரிடம் நேரடியாகக் கேளுங்கள். CDM 360 பட்டியல்களைக் காட்டுகிறது; முன்பதிவை உறுதிப்படுத்தாது.</p>
              </div>
            }
          </div>
          <a class="post-job-button" routerLink="/jobs/submit"><i class="bi bi-plus-circle" aria-hidden="true"></i>{{ i18n.language() === 'ta' ? 'புதிய வேலை இடுகையிடவும்' : 'Post New Job' }}</a>
        </header>
        <app-listing-directory [category]="selected.subcategory" />
      } @else {
        <h1 #heading tabindex="-1" id="listing-page-title">{{ i18n.language() === 'ta' ? 'சேவை கிடைக்கவில்லை' : 'Service not found' }}</h1>
        <p class="state" role="status">{{ i18n.language() === 'ta' ? 'இந்த வகை அல்லது உட்பிரிவு தற்போது கிடைக்கவில்லை.' : 'This category or subcategory is not currently available.' }}</p>
        <a class="state-link" routerLink="/services">{{ i18n.language() === 'ta' ? 'அனைத்து சேவைகளையும் பார்க்க' : 'Browse all services' }}</a>
      }
      </section>
    </div>
  `,
  styles: `
    :host { display:block; min-width:0; padding-block:1.25rem 2.5rem; color:var(--cdm-navy); }
    .service-listings-page { width:100%; max-width:var(--cdm-content-width); margin:0 auto; }
    .breadcrumbs { display:flex; align-items:center; flex-wrap:wrap; gap:.55rem; margin-bottom:1rem; color:var(--cdm-muted); font-size:.84rem; }
    .breadcrumbs a, .state-link { color:var(--cdm-royal-blue); }
    .listing-page-heading { display:flex; align-items:center; justify-content:space-between; gap:1.25rem; padding:clamp(1.25rem,3vw,2rem); border:1px solid var(--cdm-border); border-radius:16px; background:#fff; }
    .heading-copy { min-width:0; }
    .post-job-button { display:inline-flex; align-items:center; justify-content:center; gap:.45rem; min-height:44px; flex:none; padding:.65rem .9rem; border-radius:9px; background:var(--cdm-btn-primary); color:var(--cdm-white); font-weight:750; text-decoration:none; white-space:nowrap; }
    .post-job-button:hover { background:var(--cdm-navy); color:var(--cdm-white); }
    .eyebrow { margin:0 0 .4rem; color:var(--cdm-royal-blue); font-size:.72rem; font-weight:800; letter-spacing:.12em; }
    h1 { color:var(--cdm-navy); font-size:clamp(1.55rem,3vw,2rem); margin:0; overflow-wrap:anywhere; }
     .secondary, .description, .category-guidance { color:var(--cdm-muted); line-height:1.7; }
     .category-guidance { max-width:72ch; margin:.75rem 0 0; }
     .category-guidance p { margin:.45rem 0 0; }
    .secondary { margin:.3rem 0 0; }
    .description { margin:.5rem 0 0; white-space:pre-line; }
    .state { display:flex; align-items:center; flex-wrap:wrap; gap:.75rem; margin:1rem 0; padding:1rem 1.15rem; border:1px solid var(--cdm-border); border-radius:13px; background:white; color:var(--cdm-muted); line-height:1.7; }
    .state-link { display:inline-flex; align-items:center; min-height:44px; margin-top:1rem; }
    button { min-height:44px; border:1px solid var(--cdm-btn-primary); border-radius:9px; background:var(--cdm-btn-primary); color:var(--cdm-white); padding:.65rem .9rem; font:inherit; font-weight:700; cursor:pointer; }
     button:focus-visible,a:focus-visible { outline:3px solid color-mix(in srgb, var(--cdm-btn-primary) 31%, transparent); outline-offset:3px; }
     @media (max-width:600px) { .listing-page-heading { align-items:stretch; flex-direction:column; } .post-job-button { width:100%; } }
  `,
})
export class ServiceListingsPageComponent implements OnInit {
  protected readonly categories = inject(ServiceCategoryService);
  protected readonly i18n = inject(LanguageService);
  private readonly seo = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  protected readonly selection = computed<CategorySelection | undefined>(() => {
    const parent = findCategory(this.categories.categories(), this.params().get('categorySlug') ?? '');
    const subcategorySlug = this.params().get('subcategorySlug') ?? '';
    const subcategory = parent?.subcategories.find(category => category.slug === subcategorySlug);
    return parent && subcategory ? { parent, subcategory } : undefined;
  });
  protected readonly isAccommodationCategory = computed(() =>
    this.selection()?.subcategory.slug === 'lodge-stay',
  );
  private readonly heading = viewChild<ElementRef<HTMLHeadingElement>>('heading');

  constructor() {
    effect(() => {
      const selected = this.selection();
      if (!selected) {
        if (!this.categories.loading()) {
          const parent = this.params().get('categorySlug') ?? '';
          const child = this.params().get('subcategorySlug') ?? '';
          this.seo.update({
            title: 'Service Category Not Found | CDM 360',
            description: 'This service category is not currently available.',
            path: `/services/${parent}/${child}`,
            robots: 'noindex,nofollow',
            language: this.i18n.language(),
          });
        }
        return;
      }
      const language = this.i18n.language();
      const canonicalPath = `/services/${selected.parent.slug}/${selected.subcategory.slug}`;
      const isIndexable = SEO_INDEXABLE_PATHS.includes(canonicalPath);
      const categoryName = language === 'ta'
        ? selected.subcategory.nameTamil
        : selected.subcategory.nameEnglish;
      const breadcrumbLabels = language === 'ta'
        ? {
            home: 'முகப்பு',
            services: 'சேவைகள்',
            parent: selected.parent.nameTamil,
            subcategory: selected.subcategory.nameTamil,
          }
        : {
            home: 'Home',
            services: 'Services',
            parent: selected.parent.nameEnglish,
            subcategory: selected.subcategory.nameEnglish,
          };
      this.seo.update({
        title: language === 'ta'
          ? selected.subcategory.slug === 'lodge-stay'
            ? `சிதம்பரம் ஹோட்டல்கள் மற்றும் தங்குமிடங்கள் | ${categoryName} | நம் சிதம்பரம்`
            : `${categoryName} | நம் சிதம்பரம்`
          : selected.subcategory.slug === 'lodge-stay'
            ? `Hotels & Places to Stay in Chidambaram | ${categoryName} | CDM 360`
            : `${categoryName} in Chidambaram | CDM 360`,
        description: language === 'ta'
          ? selected.subcategory.slug === 'lodge-stay'
            ? 'சிதம்பரத்தில் ஹோட்டல்கள், தங்கும் விடுதிகள் மற்றும் அறைகளுக்கான வெளியிடப்பட்ட பட்டியல்களைப் பாருங்கள். கட்டணம், கிடைக்கும் நிலை மற்றும் நடராஜர் கோவிலிலிருந்து உள்ள தூரத்தை வழங்குநரிடம் உறுதிப்படுத்தவும்.'
            : `சிதம்பரத்தில் ${categoryName} தொடர்பான வெளியிடப்பட்ட உள்ளூர் சேவைகளைப் பாருங்கள். விவரங்களை வழங்குநரிடம் உறுதிப்படுத்தவும்.`
          : selected.subcategory.slug === 'lodge-stay'
            ? 'Find hotels, lodges, rooms and places to stay in Chidambaram. Browse published listings and contact providers to confirm rates, availability and distance from Nataraja Temple.'
            : selected.subcategory.description?.trim()
              || `Browse published, verified ${categoryName} listings in Chidambaram. Contact providers to confirm details.`,
        path: canonicalPath,
        robots: isIndexable ? 'index,follow' : 'noindex,follow',
        language,
        structuredData: this.seo.breadcrumbSchema([
          { name: breadcrumbLabels.home, path: '/' },
          { name: breadcrumbLabels.services, path: '/services' },
          { name: breadcrumbLabels.parent, path: `/services/category/${selected.parent.slug}` },
          { name: breadcrumbLabels.subcategory, path: canonicalPath },
        ]),
      });
    });
    afterRenderEffect(() => {
      this.params();
      this.heading()?.nativeElement.focus({ preventScroll: true });
    });
  }

  ngOnInit(): void {
    void this.categories.load();
  }
}
