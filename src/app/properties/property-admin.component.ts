import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { PropertyListing } from './property.models';
import { SupabaseService } from '../core/services/supabase.service';

@Component({selector:'app-property-admin',changeDetection:ChangeDetectionStrategy.OnPush,template:`<main class="admin"><h1>Property moderation</h1><button (click)="load()">Refresh</button>@if(error()){<p role="alert">{{error()}}</p>}@for(p of rows();track p.id){<article><div><h2>{{p.title}}</h2><p>{{p.listing_purpose}} · {{p.location}} · {{p.approval_status}} / {{p.availability_status}}</p></div><div class="actions">@if(p.approval_status==='pending'){<button (click)="review(p.id,'approve')">Approve</button><button (click)="review(p.id,'reject')">Reject</button>}@if(p.approval_status==='approved'){<button (click)="review(p.id,'sold')">Sold</button><button (click)="review(p.id,'rented')">Rented</button><button (click)="feature(p)">Feature</button>}</div></article>}@empty{<p>No property listings.</p>}</main>`,styles:[`.admin{max-width:1000px;margin:auto;padding:2rem 1rem}article{display:flex;justify-content:space-between;gap:1rem;padding:1rem;border-bottom:1px solid #dce3ec}.actions{display:flex;gap:.5rem;align-items:center;flex-wrap:wrap}button{padding:.6rem .9rem;border:0;border-radius:7px;background:#1756a9;color:white}@media(max-width:600px){article{display:block}.actions{margin-top:.7rem}}`]})
export class PropertyAdminComponent{
 private readonly db=inject(SupabaseService);readonly rows=signal<PropertyListing[]>([]);readonly error=signal('');
 constructor(){void this.load();}
 async load():Promise<void>{const {data,error}=await this.db.client.from('property_listings').select('*').order('created_at',{ascending:false});if(error){this.error.set(error.message);return;}this.rows.set((data??[]) as PropertyListing[]);}
 async review(id:string,decision:string):Promise<void>{const reason=decision==='reject'?prompt('Rejection reason?'):null;const {error}=await this.db.client.rpc('admin_review_property',{_id:id,_decision:decision,_reason:reason});if(error)this.error.set(error.message);else await this.load();}
 async feature(row:PropertyListing):Promise<void>{const {error}=await this.db.client.from('property_listings').update({is_featured:true}).eq('id',row.id);if(error)this.error.set(error.message);else await this.load();}
}
