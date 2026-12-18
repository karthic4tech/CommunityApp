import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { LanguageService } from '../core/services/language.service';
import { ConnectCategory, ConnectLocation, LocalConnectService, LocalOffer } from '../core/services/local-connect.service';
import { SupabaseService } from '../core/services/supabase.service';
import { AnalyticsService } from '../core/services/analytics.service';
import { SeoService } from '../core/services/seo.service';

@Component({
  selector: 'app-local-offers',
  imports: [DatePipe, CurrencyPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="offers-page" aria-labelledby="offers-title" [attr.aria-busy]="loading() || saving()">
      <header class="hero"><p class="eyebrow">CDM 360 · SUPPORT LOCAL</p><h1 id="offers-title">{{ta()?'இன்றைய சிறந்த உள்ளூர் சலுகைகள்':'Today’s Best Local Offers'}}</h1><p>{{ta()?'சிதம்பரத்தைச் சுற்றியுள்ள கடைகள் மற்றும் வணிகங்களின் உண்மையான சலுகைகளைக் கண்டறியுங்கள்.':'Discover deals from shops and businesses around Chidambaram.'}}</p><a class="button" routerLink="/business/offers">{{ta()?'உங்கள் வணிகச் சலுகையைச் சேர்க்கவும்':'Manage business offers'}}</a></header>
      <section class="filters" aria-label="Offer filters"><label>{{ta()?'வகை':'Category'}}<select [value]="categoryFilter()" (change)="categoryFilter.set($any($event.target).value)"><option value="">{{ta()?'அனைத்து வகைகள்':'All categories'}}</option>@for(item of categories();track item.id){<option [value]="item.id">{{ta()?item.name_ta:item.name_en}}</option>}</select></label><label>{{ta()?'பகுதி':'Locality'}}<select [value]="localityFilter()" (change)="localityFilter.set($any($event.target).value)"><option value="">{{ta()?'அனைத்து பகுதிகள்':'All localities'}}</option>@for(place of localities();track place.id){<option [value]="place.id">{{ta()?place.name_ta:(place.name_en||place.name_ta)}}</option>}</select></label><label class="check"><input type="checkbox" [checked]="endingSoon()" (change)="endingSoon.set($any($event.target).checked)">{{ta()?'விரைவில் முடிவடையும்':'Ending soon'}}</label><button class="outline" type="button" (click)="applyFilters()">{{ta()?'வடிகட்டவும்':'Apply filters'}}</button></section>
      @if(error();as message){<p class="error" role="alert">{{message}} <button type="button" (click)="load()">{{ta()?'மீண்டும் முயற்சி':'Retry'}}</button></p>}
      @if(loading()){<div class="offer-grid" aria-label="Loading offers">@for(n of [1,2,3];track n){<article class="skeleton" aria-hidden="true"></article>}</div>}
      @else if(!offers().length){<section class="empty"><i class="bi bi-ticket-perforated" aria-hidden="true"></i><h2>{{ta()?'தற்போது செயல்பாட்டில் உள்ள சலுகைகள் இல்லை':'No active offers right now'}}</h2><p>{{ta()?'பின்னர் மீண்டும் பார்க்கவும் அல்லது உங்கள் உள்ளூர் கடையிடம் நேரடியாகக் கேட்கவும்.':'Check back later or contact local businesses directly.'}}</p></section>}
      @else{<section class="offer-grid" aria-label="Current local offers">@for(offer of offers();track offer.id){<article class="offer-card"><div class="offer-top"><span class="offer-tag">{{typeLabel(offer.offer_type)}}</span>@if(offer.status==='active'||offer.status==='approved'){<span class="eligible">{{ta()?'செயலில்':'Active'}}</span>}</div><p class="business">{{offer.service_providers?.display_name||'Local business'}} @if(offer.service_providers?.verification_status==='verified'){<span class="verified" [attr.aria-label]="ta()?'சரிபார்க்கப்பட்ட வழங்குநர்':'Verified provider'"><i class="bi bi-patch-check-fill" aria-hidden="true"></i></span>}</p><h2>{{ta()?offer.title_ta:(offer.title_en||offer.title_ta)}}</h2><p class="description">{{ta()?offer.description_ta:(offer.description_en||offer.description_ta)}}</p>@if(offer.original_price!==null||offer.offer_price!==null){<p class="prices">@if(offer.original_price!==null){<s>{{offer.original_price|currency:'INR':'symbol':'1.0-2'}}</s>} @if(offer.offer_price!==null){<strong>{{offer.offer_price|currency:'INR':'symbol':'1.0-2'}}</strong>} @if(discountPercentage(offer);as discount){<span class="offer-tag">{{discount}}% off</span>}</p>}<p class="locality"><i class="bi bi-geo-alt" aria-hidden="true"></i> {{ta()?(offer.locations?.name_ta||'சிதம்பரம்'):(offer.locations?.name_en||offer.locations?.name_ta||'Chidambaram')}}</p><p class="validity">{{ta()?'செல்லுபடியாகும் வரை':'Valid until'}} {{offer.ends_at|date:'mediumDate'}}</p>@if(offer.coupon_code){<p><strong>{{ta()?'கூப்பன் குறியீடு':'Coupon'}}:</strong> <code>{{offer.coupon_code}}</code></p>}<details><summary>{{ta()?'விதிமுறைகள் மற்றும் வழிமுறைகள்':'Terms and redemption'}}</summary><p>{{offer.terms}}</p><p>{{offer.redemption_instructions}}</p></details><a class="contact" [href]="businessContact(offer.business_id)" (click)="contact(offer)">{{ta()?'வணிகத்தைப் பார்க்கவும்':'View business details'}} <i class="bi bi-arrow-up-right" aria-hidden="true"></i></a>@if(auth.isAuthenticated()){<button class="report" type="button" (click)="report(offer.id)">{{ta()?'சலுகையைப் புகாரளிக்க':'Report offer'}}</button>}@if(auth.isAdmin()){<div class="moderation"><button type="button" (click)="review(offer.id,'approve')">Approve</button><button type="button" (click)="review(offer.id,'reject')">Reject</button><button type="button" (click)="review(offer.id,'remove')">Remove</button></div>}</article>}</section>}
    </main>
  `,
  styles: [`
    :host{display:block;min-width:0;overflow-x:clip;color:#102a4c}.offers-page{width:min(100% - 2rem,1180px);margin:2rem auto 4rem}.hero{padding:clamp(1.5rem,4vw,3rem);border:1px solid #dceaf5;border-radius:22px;background:linear-gradient(125deg,#effaf8,#eff6ff)}.eyebrow{color:#0d766e;font-size:.75rem;font-weight:800;letter-spacing:.12em}.hero h1{color:#1d4e9e;font-size:clamp(1.8rem,5vw,3rem)}.hero>p:not(.eyebrow){color:#334155;line-height:1.6}.button,.contact{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:.65rem .9rem;border-radius:9px;background:#0d9488;color:white;font-weight:750;text-decoration:none}.filters{display:flex;flex-wrap:wrap;align-items:end;gap:.75rem;margin:1.4rem 0}.filters label{display:grid;gap:.35rem;min-width:180px;font-size:.85rem;font-weight:700}.filters select{min-height:44px;padding:.5rem;border:1px solid #cbd5e1;border-radius:8px;background:white;color:#102a4c;font:inherit}.filters .check{display:flex;align-items:center;min-height:44px}.outline{min-height:44px;padding:.5rem .85rem;border:1px solid #0d9488;border-radius:8px;background:white;color:#0d766e;font-weight:750}.offer-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1rem}.offer-card{display:flex;flex-direction:column;gap:.55rem;min-width:0;padding:1.1rem;border:1px solid #e2e8f0;border-radius:16px;background:#fff;box-shadow:0 8px 24px #102a4c0c}.offer-top{display:flex;justify-content:space-between}.offer-tag,.eligible{padding:.25rem .5rem;border-radius:20px;background:#e0f2fe;color:#075985;font-size:.75rem;font-weight:750}.eligible{background:#dcfce7;color:#166534}.business{margin:.3rem 0 0;color:#475569;font-weight:700}.verified{color:#0d9488}.offer-card h2{margin:0;color:#1d4e9e;font-size:1.2rem;line-height:1.35;overflow-wrap:anywhere}.description{color:#334155;line-height:1.6}.prices{display:flex;align-items:center;gap:.7rem}.prices s{color:#64748b}.prices strong{color:#0d766e;font-size:1.25rem}.locality,.validity{margin:0;color:#475569;font-size:.87rem}.offer-card details{padding:.65rem 0;border-top:1px solid #e2e8f0;color:#334155}.offer-card summary{cursor:pointer;font-weight:700}.offer-card details p{line-height:1.6}.contact{margin-top:auto;gap:.5rem}.report{min-height:40px;align-self:flex-start;border:0;background:transparent;color:#1d4e9e;text-decoration:underline;text-underline-offset:3px}.empty{padding:2.5rem 1rem;border:1px dashed #cbd5e1;border-radius:16px;text-align:center;background:#f8fafc}.empty i{color:#0d9488;font-size:2rem}.empty h2{color:#1d4e9e}.skeleton{min-height:300px;border-radius:16px;background:linear-gradient(90deg,#f1f5f9,#e2e8f0,#f1f5f9);background-size:200% 100%;animation:pulse 1.4s ease-in-out infinite}.error{padding:1rem;color:#991b1b;background:#fef2f2}.moderation{display:flex;flex-wrap:wrap;gap:.4rem}.moderation button{min-height:40px;border:1px solid #cbd5e1;border-radius:8px;background:white;color:#1d4e9e}.offers-page :is(a,button,select,input,summary):focus-visible{outline:3px solid #1d4e9e;outline-offset:3px}@keyframes pulse{to{background-position:-200% 0}}@media(max-width:900px){.offer-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){.offer-grid{grid-template-columns:1fr}.filters label{flex:1 1 100%}}
  `],
})
export class OffersComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly service = inject(LocalConnectService);
  private readonly supabase = inject(SupabaseService);
  private readonly i18n = inject(LanguageService);
  private readonly analytics = inject(AnalyticsService);
  private readonly seo = inject(SeoService);
  protected readonly ta = computed(() => this.i18n.language() === 'ta');
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly offers = signal<LocalOffer[]>([]);
  protected readonly categories = signal<ConnectCategory[]>([]);
  protected readonly localities = signal<ConnectLocation[]>([]);
  protected readonly categoryFilter = signal('');
  protected readonly localityFilter = signal('');
  protected readonly endingSoon = signal(false);
  async ngOnInit(): Promise<void> {
    this.seo.update({title:'Today’s Local Offers in Chidambaram | CDM 360',description:'Discover current promotions from local businesses in Chidambaram. Confirm terms and availability directly with each business.',path:'/offers',language:'en'});
    try { const [categories,localities]=await Promise.all([this.service.categories(),this.service.localities()]);this.categories.set(categories);this.localities.set(localities);await this.load(); }
    catch(error){this.error.set(error instanceof Error?error.message:'Unable to load offers.');this.loading.set(false);}
  }
  protected async load():Promise<void>{this.loading.set(true);this.error.set(null);try{this.offers.set(await this.service.offers({categoryId:this.categoryFilter()||undefined,localityId:this.localityFilter()||undefined,endingSoon:this.endingSoon()}));for(const offer of this.offers())this.analytics.trackOnce('offer_view',offer.id,{public_offer_id:offer.id});}catch(error){this.error.set(error instanceof Error?error.message:'Unable to load offers.');}finally{this.loading.set(false);}}
  protected applyFilters():void{this.analytics.track('offer_filter_apply');void this.load();}
  protected typeLabel(type:string):string{return ({percentage_discount:'Percentage discount',fixed_discount:'Fixed amount discount',special_price:'Special price',buy_one_get_one:'Buy one, get one',free_addon:'Free add-on',general_promotion:'Promotion'} as Record<string,string>)[type]??'Promotion';}
  protected discountPercentage(offer:LocalOffer):number|null{return offer.original_price!==null&&offer.offer_price!==null&&offer.original_price>0&&offer.offer_price<=offer.original_price?Math.round((offer.original_price-offer.offer_price)*10000/offer.original_price)/100:null;}
  protected businessContact(providerId:string):string{return `/businesses?provider=${encodeURIComponent(providerId)}`;}
  protected contact(offer:LocalOffer):void{this.analytics.track('offer_contact_click',{public_offer_id:offer.id});}
  protected async report(id:string):Promise<void>{try{await this.service.reportOffer(id);this.error.set('Thank you. Your report has been submitted for review.');}catch(error){this.error.set(error instanceof Error?error.message:'Unable to submit report.');}}
  protected async review(id:string,decision:'approve'|'reject'|'remove'):Promise<void>{this.saving.set(true);try{await this.service.reviewOffer(id,decision);await this.load();}catch(error){this.error.set(error instanceof Error?error.message:'Moderation failed.');}finally{this.saving.set(false);}}
}

@Component({
  selector: 'app-business-offers',
  imports: [DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="offers-page" aria-labelledby="business-offers-title"><header class="hero"><a routerLink="/offers">← Browse public offers</a><h1 id="business-offers-title">Business offers</h1><p>Create genuine promotions for a business you own. Submitted offers require editorial review.</p></header>
      @if(error();as message){<p class="error" role="alert">{{message}}</p>}@if(success()){<p class="success" role="status">{{success()}}</p>}
      <form class="offer-form" (submit)="save($event,business.value,category.value,titleTa.value,titleEn.value,descriptionTa.value,descriptionEn.value,type.value,original.value,price.value,starts.value,ends.value,coupon.value,instructions.value,terms.value)">
        <label>Business<select #business required><option value="">Choose an owned business</option>@for(item of businesses();track item.id){<option [value]="item.id">{{item.display_name}}</option>}</select></label>
        <label>Category<select #category required><option value="">Choose a category</option>@for(item of categories();track item.id){<option [value]="item.id">{{item.name_en}} · {{item.name_ta}}</option>}</select></label>
        <label>Offer type<select #type required><option value="general_promotion">General promotion</option><option value="percentage_discount">Percentage discount</option><option value="fixed_discount">Fixed amount discount</option><option value="special_price">Special price</option><option value="buy_one_get_one">Buy one, get one</option><option value="free_addon">Free add-on</option></select></label>
        <label>Offer title (Tamil)<input #titleTa required maxlength="160" lang="ta"></label><label>Offer title (English)<input #titleEn maxlength="160"></label>
        <label>Description (Tamil)<textarea #descriptionTa required minlength="10" maxlength="3000" lang="ta"></textarea></label><label>Description (English)<textarea #descriptionEn maxlength="3000"></textarea></label>
        <label>Original price (optional)<input #original type="number" min="0" step=".01"></label><label>Offer price (optional)<input #price type="number" min="0" step=".01"></label>
        <label>Starts at<input #starts required type="datetime-local"></label><label>Ends at<input #ends required type="datetime-local"></label>
        <label>Coupon code (optional)<input #coupon maxlength="60"></label><label>How to redeem<textarea #instructions required minlength="1" maxlength="1000"></textarea></label><label class="wide">Terms and conditions<textarea #terms required minlength="3" maxlength="2000"></textarea></label>
        <p class="disclaimer wide">Do not advertise regulated or prohibited products. Do not claim price savings unless the comparison price is genuine. Offers are for discovery and contact only; no checkout or inventory guarantee is provided.</p>
        <button class="button wide" type="submit" [disabled]="saving()">{{saving()?'Saving…':'Save draft'}}</button>
      </form>
      <section class="my-offers"><h2>Your offers</h2>@if(loading()){<p role="status">Loading…</p>}@for(offer of mine();track offer.id){<article><div><strong>{{offer.title_en||offer.title_ta}}</strong><span>{{offer.status}} · ends {{offer.ends_at|date:'mediumDate'}}</span></div>@if(['draft','rejected'].includes(offer.status)){<button type="button" (click)="submitOffer(offer.id)">Submit for review</button>}@if(['active','approved'].includes(offer.status)){<button type="button" (click)="pauseOffer(offer.id,true)">Pause offer</button>}@if(offer.status==='paused'){<button type="button" (click)="pauseOffer(offer.id,false)">Resume for review</button>}</article>}@if(!loading()&&!mine().length){<p>No offers yet.</p>}</section>
    </main>
  `,
  styles: [`
    :host{display:block;color:#102a4c;overflow-x:clip}.offers-page{width:min(100% - 2rem,1000px);margin:2rem auto 4rem}.hero{padding:1.5rem;border-radius:18px;background:linear-gradient(125deg,#effaf8,#eff6ff)}h1{color:#1d4e9e}.offer-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem;margin-top:1.25rem;padding:1.25rem;border:1px solid #e2e8f0;border-radius:16px;background:white}.offer-form label{display:grid;gap:.4rem;font-weight:700}.offer-form input,.offer-form select,.offer-form textarea{width:100%;min-height:44px;padding:.6rem;border:1px solid #cbd5e1;border-radius:8px;background:white;color:#102a4c;font:inherit}.offer-form textarea{min-height:90px}.wide{grid-column:1/-1}.button{min-height:46px;border:0;border-radius:9px;background:#0d9488;color:white;font:inherit;font-weight:750}.button:disabled{opacity:.5}.disclaimer{margin:0;color:#475569;line-height:1.6}.my-offers{margin-top:2rem}.my-offers article{display:flex;justify-content:space-between;gap:1rem;padding:1rem;border:1px solid #e2e8f0;border-radius:12px}.my-offers article div{display:grid;gap:.3rem}.my-offers span{color:#475569}.my-offers button{min-height:42px;padding:.5rem .7rem;border:0;border-radius:8px;background:#1d4e9e;color:white}.error{color:#991b1b}.success{color:#166534;padding:1rem;background:#f0fdf4}@media(max-width:600px){.offer-form{grid-template-columns:1fr}.wide{grid-column:auto}.my-offers article{flex-direction:column}}
  `],
})
export class BusinessOffersComponent implements OnInit {
  private readonly service=inject(LocalConnectService);
  private readonly supabase=inject(SupabaseService);
  protected readonly businesses=signal<{id:string;display_name:string}[]>([]);
  protected readonly categories=signal<ConnectCategory[]>([]);
  protected readonly mine=signal<LocalOffer[]>([]);
  protected readonly loading=signal(true);
  protected readonly saving=signal(false);
  protected readonly error=signal<string|null>(null);
  protected readonly success=signal('');
  async ngOnInit():Promise<void>{
    try{
      const user=(await this.supabase.client.auth.getUser()).data.user;
      if(!user)throw new Error('Sign in to manage business offers.');
      const [businesses,categories,mine]=await Promise.all([
        this.supabase.client.from('service_providers').select('id,display_name').eq('owner_user_id',user.id).eq('provider_type','business'),
        this.service.categories(),this.service.myBusinessOffers(),
      ]);
      if(businesses.error)throw businesses.error;
      this.businesses.set(businesses.data??[]);this.categories.set(categories);this.mine.set(mine);
    }catch(error){this.error.set(error instanceof Error?error.message:'Unable to load your businesses.');}
    finally{this.loading.set(false);}
  }
  protected async save(event:Event,businessId:string,categoryId:string,titleTa:string,titleEn:string,descriptionTa:string,descriptionEn:string,type:string,original:string,price:string,starts:string,ends:string,coupon:string,instructions:string,terms:string):Promise<void>{
    event.preventDefault();this.error.set(null);this.success.set('');
    const originalPrice=original?Number(original):null,offerPrice=price?Number(price):null;
    if(new Date(ends)<=new Date(starts)){this.error.set('End date must be after start date.');return;}
    if(originalPrice!==null&&offerPrice!==null&&offerPrice>originalPrice){this.error.set('Offer price cannot exceed original price.');return;}
    this.saving.set(true);
    try{
      await this.service.createOffer({businessId,categoryId,localityId:null,titleTa,titleEn,descriptionTa,descriptionEn,offerType:type,originalPrice,offerPrice,startAt:new Date(starts).toISOString(),endAt:new Date(ends).toISOString(),coupon,instructions,terms});
      this.success.set('Draft saved. Review it below and submit when ready.');
      this.mine.set(await this.service.myBusinessOffers());
    }catch(error){this.error.set(error instanceof Error?error.message:'Unable to save offer.');}
    finally{this.saving.set(false);}
  }
  protected async submitOffer(id:string):Promise<void>{this.saving.set(true);try{await this.service.submitOffer(id);this.mine.set(await this.service.myBusinessOffers());}catch(error){this.error.set(error instanceof Error?error.message:'Unable to submit offer.');}finally{this.saving.set(false);}}
  protected async pauseOffer(id:string,paused:boolean):Promise<void>{this.saving.set(true);try{await this.service.setOfferPaused(id,paused);this.mine.set(await this.service.myBusinessOffers());}catch(error){this.error.set(error instanceof Error?error.message:'Unable to update offer.');}finally{this.saving.set(false);}}
}

@Component({
  selector: 'app-admin-offers',
  imports: [DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main class="offers-page" aria-labelledby="review-title"><header class="hero"><a routerLink="/admin">← Admin dashboard</a><h1 id="review-title">Offer review</h1><p>Review pending local promotions. Approval means editorial eligibility, not a guarantee of the offer or business.</p></header>@if(error();as message){<p class="error" role="alert">{{message}}</p>}@if(loading()){<p role="status">Loading offers…</p>}@else if(!offers().length){<p class="empty">No offers are waiting for review.</p>}@else{@for(offer of offers();track offer.id){<article class="offer-card"><p class="business">{{offer.service_providers?.display_name||'Business'}} · {{offer.service_categories?.name_en}}</p><h2>{{offer.title_en||offer.title_ta}}</h2><p>{{offer.description_en||offer.description_ta}}</p><p>{{offer.starts_at|date:'medium'}} – {{offer.ends_at|date:'medium'}}</p><details><summary>Terms</summary><p>{{offer.terms}}</p><p>{{offer.redemption_instructions}}</p></details><div class="moderation"><button type="button" [disabled]="saving()" (click)="decide(offer.id,'approve')">Approve</button><button type="button" [disabled]="saving()" (click)="decide(offer.id,'reject')">Reject</button><button type="button" [disabled]="saving()" (click)="decide(offer.id,'remove')">Remove</button></div></article>}}</main>`,
  styles: [`
    :host{display:block;color:#102a4c}.offers-page{width:min(100% - 2rem,1000px);margin:2rem auto 4rem}.hero{padding:1.5rem;border-radius:18px;background:linear-gradient(125deg,#effaf8,#eff6ff)}h1{color:#1d4e9e}.offer-card{margin-top:1rem;padding:1.2rem;border:1px solid #e2e8f0;border-radius:14px;background:white}.offer-card h2{color:#1d4e9e}.moderation{display:flex;flex-wrap:wrap;gap:.5rem}.moderation button{min-height:44px;padding:.5rem .8rem;border:0;border-radius:8px;background:#1d4e9e;color:#fff}.moderation button:last-child{background:#991b1b}.error{color:#991b1b}.empty{padding:1.5rem;border:1px dashed #cbd5e1;border-radius:12px}
  `],
})
export class AdminOffersComponent implements OnInit {
  private readonly service=inject(LocalConnectService);
  protected readonly offers=signal<LocalOffer[]>([]);
  protected readonly loading=signal(true);
  protected readonly saving=signal(false);
  protected readonly error=signal<string|null>(null);
  async ngOnInit():Promise<void>{await this.load();}
  private async load():Promise<void>{this.loading.set(true);this.error.set(null);try{this.offers.set(await this.service.offersForReview());}catch(error){this.error.set(error instanceof Error?error.message:'Unable to load moderation queue.');}finally{this.loading.set(false);}}
  protected async decide(id:string,decision:'approve'|'reject'|'remove'):Promise<void>{this.saving.set(true);try{await this.service.reviewOffer(id,decision);await this.load();}catch(error){this.error.set(error instanceof Error?error.message:'Moderation action failed.');}finally{this.saving.set(false);}}
}
