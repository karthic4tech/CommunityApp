import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { PropertyService } from './property.service';
import { PropertyListing } from './property.models';
import { SeoService } from '../core/services/seo.service';

@Component({
  selector: 'app-property-details',
  imports: [CurrencyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if(property();as p){<main class="detail"><p><a href="/properties">← Properties</a></p><p class="badge">{{p.listing_purpose}} · {{p.listed_by}}</p><h1>{{p.title}}</h1><strong class="price">{{p.price|currency:'INR':'symbol':'1.0-0'}}</strong><section class="specs"><span>{{p.location}}</span><span>{{p.area_sqft}} sq ft</span>@if(p.bhk){<span>{{p.bhk}} BHK</span>}<span>{{p.property_type.replace('_',' ')}}</span></section><p class="description">{{p.description}}</p>@if(p.google_maps_url){<a [href]="p.google_maps_url" target="_blank" rel="noopener noreferrer">Open map</a>}@if(p.contact_publish_consent){<div class="actions"><a [href]="'tel:'+p.mobile_number">Call owner</a><a [href]="whatsapp(p)" target="_blank" rel="noopener noreferrer">WhatsApp</a></div>}@else{<p>Contact details are not publicly available.</p>}<button (click)="share(p)">Share property</button></main>}@else{<main class="detail"><h1>Property unavailable</h1><p>This listing may have been removed or is no longer available.</p></main>}`,
  styles: [`.detail{max-width:900px;margin:auto;padding:2rem 1rem 4rem;color:var(--cdm-navy)}h1{font-size:clamp(2rem,5vw,3rem)}.badge{color:#1756a9;text-transform:capitalize}.price{font-size:1.5rem}.specs,.actions{display:flex;flex-wrap:wrap;gap:1rem;margin:1.5rem 0}.specs span{padding:.7rem 1rem;background:#f1f5f9;border-radius:9px}.description{white-space:pre-line;line-height:1.7}.actions a,button{padding:.75rem 1rem;border-radius:8px;background:#1756a9;color:white;border:0;text-decoration:none}`]
})
export class PropertyDetailsComponent {
  private readonly service=inject(PropertyService); private readonly route=inject(ActivatedRoute); private readonly seo=inject(SeoService);
  readonly property=signal<(PropertyListing & {address?:string;contact_publish_consent?:boolean;mobile_number?:string})|null>(null);
  constructor(){const slug=this.route.snapshot.paramMap.get('slug');if(slug)void this.load(slug);}
  async load(slug:string):Promise<void>{const row=await this.service.bySlug(slug);this.property.set(row as (PropertyListing & {address?:string;contact_publish_consent?:boolean;mobile_number?:string})|null);if(row)this.seo.update({title:`${row.title} | CDM360 Properties`,description:`${row.listing_purpose} property in ${row.location} · ${row.area_sqft} sq ft.`,path:`/properties/details/${row.slug}`,structuredData:{'@context':'https://schema.org','@type':'RealEstateListing',name:row.title,description:row.description,url:`https://cdm360.in/properties/details/${row.slug}`,offers:{'@type':'Offer',price:row.price,priceCurrency:'INR'}}});}
  whatsapp(p:PropertyListing):string{return `https://wa.me/${(p as PropertyListing & {whatsapp_number?:string}).whatsapp_number?.replace(/\D/g,'')??''}?text=${encodeURIComponent(`Hello, I am interested in ${p.title}: https://cdm360.in/properties/details/${p.slug}`)}`;}
  async share(p:PropertyListing):Promise<void>{if(typeof navigator!=='undefined'&&navigator.share)await navigator.share({title:p.title,url:location.href});else if(typeof navigator!=='undefined')await navigator.clipboard.writeText(location.href);}
}
