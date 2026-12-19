import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { LanguageService } from '../core/services/language.service';
import { LocalConnectService, ConnectCategory, ConnectLocation, ServiceRequestRow } from '../core/services/local-connect.service';
import { SupabaseService } from '../core/services/supabase.service';
import { AnalyticsService } from '../core/services/analytics.service';
import { SeoService } from '../core/services/seo.service';

@Component({
  selector: 'app-instant-services',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="connect-page" aria-labelledby="instant-title" [attr.aria-busy]="loading() || saving()">
      @if (success()) { <div class="success-toast" role="status" aria-live="polite"><i class="bi bi-check-circle-fill" aria-hidden="true"></i><span>{{ ta() ? 'சேவை கோரிக்கை வெற்றிகரமாக அனுப்பப்பட்டது.' : 'Service request submitted successfully.' }}</span><a routerLink="/my-service-requests">{{ ta() ? 'கோரிக்கையைப் பார்க்கவும்' : 'View request' }}</a><button type="button" aria-label="Dismiss success message" (click)="success.set(null)">×</button></div> }
      <header class="hero"><p class="eyebrow">CDM 360 · LOCAL HELP</p><h1 id="instant-title">{{ ta() ? 'சேவை தேவையா? உள்ளூர் உதவியை விரைவாகக் கண்டறியுங்கள்.' : 'Need a Service? Find Local Help Fast.' }}</h1><p>{{ ta() ? 'உங்கள் தேவையைப் பகிருங்கள். தகுதியான சேவை வழங்குநர்களுக்கு கோரிக்கை அனுப்பப்படும்.' : 'Tell us what you need. Your request may be shared with eligible local providers.' }}</p><p class="notice"><i class="bi bi-info-circle" aria-hidden="true"></i> {{ ta() ? 'இது அவசர சேவை அனுப்பும் அமைப்பு அல்ல. உயிருக்கு ஆபத்தான அவசரத்திற்கு உள்ளூர் அவசர சேவைகளை அழைக்கவும்.' : 'This is not emergency dispatch and does not guarantee availability or arrival. For life-threatening emergencies, contact local emergency services.' }}</p></header>
      @if (!auth.isAuthenticated()) { <aside class="state"><p>{{ ta() ? 'கோரிக்கையை அனுப்ப உள்நுழையவும்.' : 'Sign in before submitting a request.' }}</p><a class="button" routerLink="/auth/sign-in">{{ ta() ? 'உள்நுழைக' : 'Sign in' }}</a></aside> }
       @if (error(); as message) { <p class="error" role="alert">{{ message }}</p> }
      <form class="request-form" (submit)="submit($event,category.value,subcategory.value,locality.value,description.value,contactPhone.value,urgency.value,preferred.value,min.value,max.value)">
        <div class="field"><label for="service-category">{{ ta() ? 'சேவை வகை' : 'Service category' }}</label><select #category id="service-category" required (change)="categoryChanged(category.value)"><option value="">{{ ta() ? 'வகையைத் தேர்ந்தெடுக்கவும்' : 'Choose a category' }}</option>@for (item of parentCategories(); track item.id) { <option [value]="item.id">{{ ta() ? item.name_ta : item.name_en }}</option> }</select></div>
        <div class="field"><label for="service-subcategory">{{ ta() ? 'உட்பிரிவு (விருப்பம்)' : 'Subcategory (optional)' }}</label><select #subcategory id="service-subcategory"><option value="">{{ ta() ? 'உட்பிரிவைத் தேர்ந்தெடுக்கவும்' : 'Choose a subcategory' }}</option>@for (item of childCategories(); track item.id) { <option [value]="item.id">{{ ta() ? item.name_ta : item.name_en }}</option> }</select></div>
        <div class="field"><label for="service-locality">{{ ta() ? 'பகுதி' : 'Locality' }}</label><select #locality id="service-locality" required><option value="">{{ ta() ? 'பகுதியைத் தேர்ந்தெடுக்கவும்' : 'Choose your locality' }}</option>@for (place of localities(); track place.id) { <option [value]="place.id">{{ ta() ? place.name_ta : (place.name_en || place.name_ta) }}</option> }</select></div>
        <div class="field"><label for="service-urgency">{{ ta() ? 'எப்போது தேவை?' : 'When do you need it?' }}</label><select #urgency id="service-urgency" (change)="urgencyChanged(urgency.value)"><option value="asap">{{ ta() ? 'கூடிய விரைவில்' : 'As soon as possible' }}</option><option value="today">{{ ta() ? 'இன்று' : 'Today' }}</option><option value="scheduled">{{ ta() ? 'பின்னர் திட்டமிடவும்' : 'Schedule for later' }}</option></select></div>
        <div class="field full"><label for="request-phone">{{ ta() ? 'தொடர்பு மொபைல் எண்' : 'Contact mobile number' }}</label><input #contactPhone id="request-phone" type="tel" inputmode="numeric" autocomplete="tel" required pattern="[6-9][0-9]{9}" maxlength="10" [value]="auth.user()?.phone?.replace('+91', '') ?? ''" placeholder="9876543210"><small>{{ ta() ? 'சேவை வழங்குநர் உங்களைத் தொடர்புகொள்ள இந்த எண்ணைப் பயன்படுத்தலாம். OTP சரிபார்ப்பு இல்லை.' : 'A provider may use this number to contact you. No OTP verification is required.' }}</small></div>
        <div class="field" [hidden]="!scheduled()"><label for="preferred-at">{{ ta() ? 'விரும்பும் தேதி மற்றும் நேரம்' : 'Preferred date and time' }}</label><input #preferred id="preferred-at" type="datetime-local" [required]="scheduled()"></div>
        <div class="field full"><label for="request-description">{{ ta() ? 'சிக்கலைச் சுருக்கமாக விவரிக்கவும்' : 'Briefly describe the problem' }}</label><textarea #description id="request-description" required minlength="8" maxlength="2000" rows="4"></textarea><small>{{ ta() ? 'துல்லியமான முகவரி அல்லது தனிப்பட்ட தகவலைச் சேர்க்க வேண்டாம்.' : 'Do not include an exact address or sensitive personal information.' }}</small></div>
        <div class="field"><label for="budget-min">{{ ta() ? 'குறைந்தபட்ச பட்ஜெட் (விருப்பம்)' : 'Minimum budget (optional)' }}</label><input #min id="budget-min" type="number" min="0" step="1"></div><div class="field"><label for="budget-max">{{ ta() ? 'அதிகபட்ச பட்ஜெட் (விருப்பம்)' : 'Maximum budget (optional)' }}</label><input #max id="budget-max" type="number" min="0" step="1"></div>
         <button class="button submit" type="submit" [disabled]="saving() || !auth.isAuthenticated()">{{ saving() ? (ta() ? 'அனுப்புகிறது…' : 'Submitting…') : (ta() ? 'சேவை கோரிக்கையை அனுப்பவும்' : 'Submit service request') }}</button>
      </form>
      <section class="below"><h2>{{ ta() ? 'உங்கள் கோரிக்கைகள்' : 'Your requests' }}</h2><a routerLink="/my-service-requests">{{ ta() ? 'கோரிக்கை வரலாற்றைப் பார்க்கவும்' : 'View request history' }} →</a></section>
    </main>
  `,
  styles: [`
     :host{display:block;color:#102a4c;overflow-x:clip}.connect-page{width:min(100% - 2rem,920px);margin:2rem auto 4rem}.success-toast{position:fixed;z-index:1000;right:1.25rem;bottom:1.25rem;display:flex;align-items:center;gap:.7rem;max-width:min(36rem,calc(100vw - 2rem));padding:.9rem 1rem;border:1px solid #86efac;border-radius:12px;background:#f0fdf4;color:#14532d;box-shadow:0 8px 28px #102a4c26;font-weight:700}.success-toast i{color:#15803d}.success-toast a{color:#0755b8;white-space:nowrap}.success-toast button{width:36px;height:36px;border:0;border-radius:7px;background:transparent;color:#14532d;font-size:1.35rem;cursor:pointer}.hero{padding:clamp(1.4rem,4vw,2.8rem);border:1px solid #dceaf5;border-radius:22px;background:linear-gradient(125deg,#effaf8,#eff6ff)}.eyebrow{color:#0d766e;font-size:.75rem;font-weight:800;letter-spacing:.12em}.hero h1{max-width:780px;color:#1d4e9e;font-size:clamp(1.8rem,5vw,3rem);line-height:1.15}.hero>p:not(.eyebrow){line-height:1.7}.notice{display:flex;gap:.6rem;padding:.8rem;border-radius:10px;background:#fff;color:#334155;font-size:.9rem}.request-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem;margin-top:1.5rem;padding:clamp(1rem,3vw,1.5rem);border:1px solid #e2e8f0;border-radius:18px;background:#fff}.field{display:grid;gap:.4rem;min-width:0}.field label{font-size:.9rem;font-weight:750}.field select,.field input,.field textarea{width:100%;min-height:46px;padding:.65rem .75rem;border:1px solid #cbd5e1;border-radius:9px;background:#fff;color:#102a4c;font:inherit}.field textarea{resize:vertical}.field small{color:#475569;line-height:1.5}.full{grid-column:1/-1}.button{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:.7rem 1rem;border:0;border-radius:9px;background:#0d9488;color:#fff;font-weight:750;text-decoration:none;cursor:pointer}.button:disabled{opacity:.55;cursor:not-allowed}.submit{grid-column:1/-1}.state,.error{margin:1rem 0;padding:1rem;border-radius:12px;background:#f8fafc}.error{border:1px solid #fecaca;color:#991b1b}.below{display:flex;align-items:center;justify-content:space-between;gap:1rem;margin-top:2rem}.below a{color:#1d4e9e;font-weight:700}.connect-page :is(a,button,input,select,textarea):focus-visible{outline:3px solid #1d4e9e;outline-offset:3px}@media(max-width:600px){.request-form{grid-template-columns:1fr}.full,.submit{grid-column:auto}.below{align-items:flex-start;flex-direction:column}.success-toast{right:.75rem;bottom:.75rem;left:.75rem;max-width:none;flex-wrap:wrap}}
  `],
})
export class InstantServicesComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly service = inject(LocalConnectService);
  private readonly analytics = inject(AnalyticsService);
  private readonly seo = inject(SeoService);
  protected readonly i18n = inject(LanguageService);
  protected readonly ta = computed(() => this.i18n.language() === 'ta');
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly scheduled = signal(false);
  protected readonly success = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly categories = signal<ConnectCategory[]>([]);
  protected readonly parentCategories = computed(() => this.categories().filter(item => !item.parent_id));
  protected readonly childCategories = computed(() => this.categories().filter(item => item.parent_id === this.selectedCategory()));
  protected readonly localities = signal<ConnectLocation[]>([]);
  private readonly selectedCategory = signal('');

  async ngOnInit(): Promise<void> {
    this.seo.update({
      title: 'Request Local Services in Chidambaram | CDM 360',
      description: 'Request help from local service providers in Chidambaram. Provider availability is not guaranteed; this is not an emergency dispatch service.',
      path: '/instant-services',
      language: 'en',
    });
    this.analytics.track('instant_service_request_start');
    try {
      const [categories, localities] = await Promise.all([this.service.categories(), this.service.localities()]);
      this.categories.set(categories); this.localities.set(localities);
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'Unable to load request options.'); }
    finally { this.loading.set(false); }
  }
  protected categoryChanged(value: string): void { this.selectedCategory.set(value); }
  protected urgencyChanged(value: string): void { this.scheduled.set(value === 'scheduled'); }
  protected async submit(event: Event, categoryId: string, subcategoryId: string, localityId: string, description: string, contactPhone: string, urgency: string, preferred: string, min: string, max: string): Promise<void> {
    event.preventDefault(); this.error.set(null); this.success.set(null);
    if (!categoryId || !localityId || description.trim().length < 8 || !/^[6-9]\d{9}$/.test(contactPhone.trim())) {
      this.error.set(this.ta() ? 'சரியான 10 இலக்க மொபைல் எண்ணை உள்ளிடவும்.' : 'Enter a valid 10-digit Indian mobile number.');
      return;
    }
    this.saving.set(true);
    try {
      const id = await this.service.createRequest({
        categoryId, subcategoryId: subcategoryId || null, localityId, description, contactPhone: `+91${contactPhone.trim()}`,
        urgency: urgency as 'asap' | 'today' | 'scheduled',
        preferredAt: urgency === 'scheduled' && preferred ? new Date(preferred).toISOString() : null,
        budgetMin: min ? Number(min) : null, budgetMax: max ? Number(max) : null,
      });
      this.analytics.track('instant_service_request_submit');
      this.success.set(id);
      globalThis.setTimeout(() => this.success.set(null), 7000);
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'Unable to submit your request.'); }
    finally { this.saving.set(false); }
  }
}

@Component({
  selector: 'app-my-service-requests',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main class="connect-page" aria-labelledby="requests-title"><header class="hero"><p class="eyebrow">CDM 360 · REQUEST HISTORY</p><h1 id="requests-title">{{ ta() ? 'எனது சேவை கோரிக்கைகள்' : 'My service requests' }}</h1><a routerLink="/instant-services">{{ ta() ? 'புதிய கோரிக்கை' : 'Create a request' }}</a></header>@if(loading()){<p role="status">Loading requests…</p>}@else if(error();as message){<p class="error" role="alert">{{message}}</p>}@else if(!requests().length){<p class="state">{{ta()?'இதுவரை கோரிக்கைகள் இல்லை.':'No service requests yet.'}}</p>}@else{<section class="request-list">@for(row of requests();track row.id){<article class="request-card"><div><h2>{{categoryName(row.category_id)}}</h2><p>{{localityName(row.locality_id)}} · {{row.urgency}}</p><p>{{row.description}}</p><small>{{row.created_at|date:'medium'}}</small></div><span class="status">{{statusLabel(row.status)}}</span>@if(['submitted','matching','provider_notified','accepted'].includes(row.status)){<button type="button" (click)="cancel(row.id)">{{ta()?'ரத்து செய்':'Cancel request'}}</button>}</article>}</section>}</main>`,
  styles: [`:host{display:block;color:#102a4c}.connect-page{width:min(100% - 2rem,920px);margin:2rem auto 4rem}.hero{padding:1.5rem;border-radius:18px;background:linear-gradient(125deg,#effaf8,#eff6ff)}h1{color:#1d4e9e}.request-list{display:grid;gap:1rem;margin-top:1.5rem}.request-card{display:flex;justify-content:space-between;gap:1rem;padding:1rem;border:1px solid #e2e8f0;border-radius:14px;background:#fff}.request-card h2{margin:0;font-size:1.1rem}.request-card p{overflow-wrap:anywhere}.status{height:max-content;padding:.35rem .65rem;border-radius:20px;background:#e0f2fe;color:#075985;text-transform:capitalize}.request-card button{align-self:center;min-height:42px;border:1px solid #cbd5e1;border-radius:8px;background:white;color:#1d4e9e}.state,.error{padding:1rem;background:#f8fafc}.error{color:#991b1b}@media(max-width:600px){.request-card{flex-direction:column}}`],
})
export class MyServiceRequestsComponent implements OnInit {
  private readonly service = inject(LocalConnectService);
  private readonly i18n = inject(LanguageService);
  protected readonly ta = computed(() => this.i18n.language() === 'ta');
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly requests = signal<ServiceRequestRow[]>([]);
  private readonly categories = signal<ConnectCategory[]>([]);
  private readonly places = signal<ConnectLocation[]>([]);
  async ngOnInit(): Promise<void> {
    try { const [rows,cats,places]=await Promise.all([this.service.myRequests(),this.service.categories(),this.service.localities()]); this.requests.set(rows);this.categories.set(cats);this.places.set(places); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'Unable to load requests.'); }
    finally { this.loading.set(false); }
  }
  protected categoryName(id: string): string { const c=this.categories().find(x=>x.id===id);return c?(this.ta()?c.name_ta:c.name_en):'Service'; }
  protected localityName(id: string): string { const l=this.places().find(x=>x.id===id);return l?(this.ta()?l.name_ta:(l.name_en||l.name_ta)):''; }
  protected statusLabel(value: string): string { return ({submitted:'Submitted · அனுப்பப்பட்டது',matching:'Matching · தேடப்படுகிறது',provider_notified:'Provider notified · வழங்குநருக்கு அனுப்பப்பட்டது',accepted:'Accepted · ஏற்கப்பட்டது',in_progress:'In progress · நடைபெறுகிறது',completed:'Completed · முடிந்தது',cancelled:'Cancelled · ரத்து செய்யப்பட்டது',expired:'Expired · காலாவதியானது',unfulfilled:'Unfulfilled · நிறைவேறவில்லை'} as Record<string,string>)[value] ?? value; }
  protected async cancel(id: string): Promise<void> { try { await this.service.cancelRequest(id); this.requests.update(rows=>rows.map(row=>row.id===id?{...row,status:'cancelled'}:row)); } catch(error) { this.error.set(error instanceof Error?error.message:'Unable to cancel request.'); } }
}

@Component({
  selector: 'app-provider-service-requests',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
   template: `<main class="connect-page"><header class="hero"><h1>Provider service requests</h1><p>Only requests dispatched to your verified provider account appear here. The customer-provided phone number is shared with dispatched providers so you can respond.</p></header>@if(error();as message){<p class="error" role="alert">{{message}}</p>}<section class="preference"><h2>Instant request availability</h2><p>Opt in for service categories and localities where you can take requests. Matching requires a published listing with coverage for the selected area.</p><form (submit)="savePreference($event,provider.value,category.value,locality.value,accepting.checked)"><label>Provider<select #provider required><option value="">Choose provider</option>@for(p of providers();track p.id){<option [value]="p.id">{{p.display_name}}</option>}</select></label><label>Service category<select #category required><option value="">Choose category</option>@for(c of parentCategories();track c.id){<option [value]="c.id">{{c.name_en}}</option>}</select></label><label>Locality<select #locality required><option value="">Choose locality</option>@for(l of locationRows();track l.id){<option [value]="l.id">{{l.name_en||l.name_ta}}</option>}</select></label><label class="check"><input #accepting type="checkbox"> Accept and stay available for requests</label><button type="submit" [disabled]="working()">Save availability</button></form></section>@if(loading()){<p role="status">Loading requests…</p>}@else if(!items().length){<p class="state">No dispatched requests available.</p>}@else{@for(item of items();track item.dispatch_id){<article class="request-card"><div><h2>{{item.request.description}}</h2><p>{{item.request.urgency}} · {{item.request.status}} · {{item.request.created_at|date:'medium'}}</p><p>{{localityName(item.request.locality_id)}} · {{categoryName(item.request.category_id)}}</p>@if(item.request.customer_phone){<p>Customer phone: <a [href]="'tel:' + item.request.customer_phone">{{item.request.customer_phone}}</a></p>}</div>@if(item.dispatch_status==='notified'){<div class="request-actions"><button type="button" [disabled]="working()" (click)="accept(item.request.id)">Accept</button><button type="button" class="decline" [disabled]="working()" (click)="decline(item.request.id)">Decline</button></div>}@else if(item.request.status==='accepted'){<button type="button" [disabled]="working()" (click)="advance(item.request.id,'in_progress')">Mark in progress</button>}@else if(item.request.status==='in_progress'){<button type="button" [disabled]="working()" (click)="advance(item.request.id,'completed')">Mark completed</button>}</article>}}</main>`,
  styles: [`:host{display:block;color:#102a4c}.connect-page{width:min(100% - 2rem,920px);margin:2rem auto 4rem}.hero{padding:1.5rem;border-radius:18px;background:linear-gradient(125deg,#effaf8,#eff6ff)}h1{color:#1d4e9e}.preference{margin:1rem 0;padding:1rem;border:1px solid #e2e8f0;border-radius:14px;background:#fff}.preference form{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:end;gap:.75rem}.preference label{display:grid;gap:.35rem;font-size:.85rem;font-weight:700}.preference select{min-height:44px;padding:.5rem;border:1px solid #cbd5e1;border-radius:8px}.preference .check{display:flex;align-items:center;grid-column:1/-1}.preference button{min-height:44px;border:0;border-radius:8px;background:#0d9488;color:white}.request-card{display:flex;justify-content:space-between;gap:1rem;margin-top:1rem;padding:1rem;border:1px solid #e2e8f0;border-radius:14px;background:white}.request-card h2{font-size:1rem}.request-card button{align-self:center;min-height:44px;padding:.5rem .8rem;border:0;border-radius:8px;background:#0d9488;color:white}.request-actions{display:flex;align-items:center;flex-wrap:wrap;gap:.5rem}.request-card button.decline{border:1px solid #b91c1c;background:#fff;color:#991b1b}.request-card button:disabled{opacity:.5}.error{color:#991b1b}.state{padding:1rem;border:1px dashed #e2e8f0;border-radius:12px}@media(max-width:650px){.preference form{grid-template-columns:1fr}.preference .check{grid-column:auto}.request-card{flex-direction:column}}`],
})
export class ProviderServiceRequestsComponent implements OnInit {
  private readonly service = inject(LocalConnectService);
  private readonly supabase = inject(SupabaseService);
  private readonly analytics = inject(AnalyticsService);
  protected readonly loading = signal(true);
  protected readonly working = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly items = signal<{dispatch_id:string;dispatch_status:string;request:ServiceRequestRow}[]>([]);
  private readonly labels = inject(LocalConnectService);
  private readonly language = inject(LanguageService);
  private readonly categoryRows = signal<ConnectCategory[]>([]);
  protected readonly locationRows = signal<ConnectLocation[]>([]);
  protected readonly providers = signal<{ id: string; display_name: string }[]>([]);
  protected readonly parentCategories = computed(() => this.categoryRows().filter(item => !item.parent_id));
  async ngOnInit(): Promise<void> {
    try {
      const [{data:userData},response,categories,localities]=await Promise.all([
        this.supabase.client.auth.getUser(),
        this.supabase.client.from('service_request_dispatches')
         .select('id,status,service_requests!inner(id,category_id,subcategory_id,locality_id,description,customer_phone,urgency,status,assigned_provider_id,created_at)')
        .in('status',['notified','accepted']).order('dispatched_at',{ascending:false}).limit(50),
        this.labels.categories(),this.labels.localities(),
      ]);
      const {data,error}=response;
      if(error)throw error;
      if(userData.user){
        const {data:providerRows,error:providerError}=await this.supabase.client.from('service_providers')
          .select('id,display_name').eq('owner_user_id',userData.user.id).eq('verification_status','verified');
        if(providerError)throw providerError;
        this.providers.set(providerRows??[]);
      }
      this.items.set((data??[]).map(row=>{
        const nested = row.service_requests;
        const request = Array.isArray(nested) ? nested[0] : nested;
        return {dispatch_id:row.id,dispatch_status:row.status,request:request as unknown as ServiceRequestRow};
      }).filter(row=>Boolean(row.request)));
      this.categoryRows.set(categories);this.locationRows.set(localities);
    } catch { this.error.set('Unable to load dispatched requests.'); }
    finally { this.loading.set(false); }
  }
  protected async accept(id:string):Promise<void>{this.working.set(true);try{await this.service.acceptRequest(id);this.analytics.track('instant_service_provider_accept');this.items.update(rows=>rows.map(row=>row.request.id===id?{...row,dispatch_status:'accepted',request:{...row.request,status:'accepted'}}:row));}catch(error){this.error.set(error instanceof Error?error.message:'This request may already have been accepted. Refresh and try again.');}finally{this.working.set(false);}}
  protected categoryName(id:string):string{const row=this.categoryRows().find(item=>item.id===id);return row?(this.language.language()==='ta'?row.name_ta:row.name_en):'Service';}
  protected localityName(id:string):string{const row=this.locationRows().find(item=>item.id===id);return row?(this.language.language()==='ta'?row.name_ta:(row.name_en||row.name_ta)):'Locality';}
  protected async advance(id:string,status:'in_progress'|'completed'):Promise<void>{this.working.set(true);try{await this.service.updateAssignedRequest(id,status);if(status==='completed')this.analytics.track('instant_service_request_complete');this.items.update(rows=>rows.map(row=>row.request.id===id?{...row,request:{...row.request,status}}:row));}catch(error){this.error.set(error instanceof Error?error.message:'Unable to update this job.');}finally{this.working.set(false);}}
  protected async decline(id:string):Promise<void>{this.working.set(true);try{await this.service.declineRequest(id);this.items.update(rows=>rows.filter(row=>row.request.id!==id));}catch(error){this.error.set(error instanceof Error?error.message:'Unable to decline this request.');}finally{this.working.set(false);}}
  protected async savePreference(event:Event,providerId:string,categoryId:string,localityId:string,accepting:boolean):Promise<void>{event.preventDefault();this.working.set(true);this.error.set(null);try{const{error}=await this.supabase.client.from('provider_service_preferences').upsert({provider_id:providerId,category_id:categoryId,locality_id:localityId,accepts_instant_requests:accepting,availability_status:accepting?'available':'unavailable',updated_at:new Date().toISOString()},{onConflict:'provider_id,category_id,locality_id'});if(error)throw error;}catch{this.error.set('Unable to save availability. Ensure the provider is verified and owns this provider record.');}finally{this.working.set(false);}}
}
