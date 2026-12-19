import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocalConnectService, ConnectCategory, ConnectLocation } from '../core/services/local-connect.service';
import { SupabaseService } from '../core/services/supabase.service';

interface AdminServiceRequest {
  id: string;
  category_id: string;
  subcategory_id: string | null;
  locality_id: string;
  description: string;
  customer_phone: string | null;
  urgency: string;
  status: string;
  created_at: string;
  expires_at: string;
}

@Component({
  selector: 'app-admin-service-requests',
  imports: [DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="admin-page" aria-labelledby="requests-title">
      <header class="page-header">
        <div><a routerLink="/admin" class="back-link">← Admin dashboard</a><p class="eyebrow">CUSTOMER SUPPORT</p><h1 id="requests-title">Instant service requests</h1><p>Review enquiries submitted by customers, including their callback number.</p></div>
        <button type="button" class="refresh" (click)="load()" [disabled]="loading()">Refresh</button>
      </header>
      @if (error(); as message) { <p class="error" role="alert">{{ message }}</p> }
      @if (loading()) { <p role="status">Loading service requests…</p> }
      @else if (!requests().length) { <p class="empty">No service requests found.</p> }
      @else {
        <div class="table-wrap">
          <table>
            <caption>Instant service enquiries submitted by customers</caption>
            <thead><tr><th scope="col">Service</th><th scope="col">Locality</th><th scope="col">Customer mobile</th><th scope="col">Request details</th><th scope="col">Urgency / status</th><th scope="col">Submitted</th><th scope="col">Action</th></tr></thead>
            <tbody>
              @for (request of requests(); track request.id) {
                <tr>
                  <td>{{ categoryName(request.category_id, request.subcategory_id) }}</td>
                  <td>{{ localityName(request.locality_id) }}</td>
                  <td>@if (request.customer_phone) { <a [href]="'tel:' + request.customer_phone">{{ request.customer_phone }}</a> } @else { Not provided }</td>
                  <td class="description">{{ request.description }}</td>
                  <td><span class="status">{{ request.urgency.replaceAll('_', ' ') }}</span><small class="status-text">{{ request.status.replaceAll('_', ' ') }}</small></td>
                  <td>{{ request.created_at | date:'medium' }}</td>
                  <td><button type="button" class="delete" [disabled]="deletingId() === request.id" (click)="deleteRequest(request)">{{ deletingId() === request.id ? 'Deleting…' : 'Delete' }}</button></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </main>
  `,
  styles: [`
    :host{display:block;color:#102a4c}.admin-page{width:min(100% - 2rem,1100px);margin:2rem auto 4rem}
    .page-header{display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;margin-bottom:1.5rem;padding:1.5rem;border:1px solid #dceaf5;border-radius:16px;background:#eff6ff}
    .back-link{color:#0755b8}.eyebrow{margin:.8rem 0 .25rem;color:#52637a;font-size:.75rem;font-weight:800;letter-spacing:.1em}
    h1{margin:0;color:#0d0759;font-size:clamp(1.5rem,4vw,2.2rem)}.page-header p:last-child,.meta{color:#475569;line-height:1.6}
    .refresh{min-height:44px;padding:.5rem .8rem;border:1px solid #0755b8;border-radius:8px;background:#fff;color:#0755b8;font:inherit;font-weight:700;cursor:pointer}
    .table-wrap{overflow-x:auto;border:1px solid #dce3ec;border-radius:12px;background:#fff}
    table{width:100%;border-collapse:collapse;text-align:left}caption{padding:.8rem 1rem;color:#475569;text-align:left}
    th,td{padding:.8rem;border-top:1px solid #e2e8f0;vertical-align:top}th{background:#f1f6ff;color:#0d0759;font-size:.84rem;white-space:nowrap}
    td{font-size:.88rem;line-height:1.5}td a{color:#0755b8;font-weight:700;white-space:nowrap}
    .description{min-width:180px;max-width:320px;white-space:pre-wrap;overflow-wrap:anywhere}
    .status{display:inline-block;padding:.25rem .55rem;border-radius:999px;background:#eaf2ff;color:#0d0759;font-size:.78rem;font-weight:700;text-transform:capitalize;white-space:nowrap}
    .status-text{display:block;margin-top:.35rem;color:#475569;text-transform:capitalize}
    .delete{min-height:38px;padding:.4rem .65rem;border:1px solid #b91c1c;border-radius:7px;background:#fff;color:#991b1b;font:inherit;font-size:.82rem;font-weight:700;cursor:pointer}.delete:disabled{opacity:.6;cursor:wait}
    .empty,.error{padding:1rem;border-radius:10px;background:#f8fafc}.error{color:#991b1b}
    :is(a,button):focus-visible{outline:3px solid #0755b8;outline-offset:3px}
    @media(max-width:600px){.page-header{flex-direction:column}.request-heading{align-items:flex-start;flex-direction:column}}
  `],
})
export class AdminServiceRequestsComponent implements OnInit {
  private readonly supabase = inject(SupabaseService);
  private readonly connect = inject(LocalConnectService);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly requests = signal<AdminServiceRequest[]>([]);
  protected readonly deletingId = signal<string | null>(null);
  private readonly categories = signal<ConnectCategory[]>([]);
  private readonly localities = signal<ConnectLocation[]>([]);

  ngOnInit(): void { void this.load(); }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [response, categories, localities] = await Promise.all([
        this.supabase.client.from('service_requests')
          .select('id,category_id,subcategory_id,locality_id,description,customer_phone,urgency,status,created_at,expires_at')
          .order('created_at', { ascending: false }).limit(200),
        this.connect.categories(),
        this.connect.localities(),
      ]);
      if (response.error) throw response.error;
      this.requests.set((response.data ?? []) as AdminServiceRequest[]);
      this.categories.set(categories);
      this.localities.set(localities);
    } catch {
      this.error.set('Unable to load service requests. Confirm the instant services database migration is applied and your admin access is active.');
      this.requests.set([]);
    } finally {
      this.loading.set(false);
    }
  }

  protected async deleteRequest(request: AdminServiceRequest): Promise<void> {
    if (!globalThis.confirm?.(`Permanently delete this ${this.categoryName(request.category_id, request.subcategory_id)} request? This cannot be undone.`)) return;
    this.deletingId.set(request.id);
    this.error.set(null);
    try {
      const { error } = await this.supabase.client.from('service_requests').delete().eq('id', request.id);
      if (error) throw error;
      this.requests.update(rows => rows.filter(row => row.id !== request.id));
    } catch {
      this.error.set('Unable to delete this request. Confirm the admin delete migration is applied and try again.');
    } finally {
      this.deletingId.set(null);
    }
  }

  protected categoryName(categoryId: string, subcategoryId: string | null): string {
    const id = subcategoryId || categoryId;
    const category = this.categories().find(row => row.id === id);
    return category?.name_en ?? 'Service';
  }

  protected localityName(localityId: string): string {
    const location = this.localities().find(row => row.id === localityId);
    return location?.name_en || location?.name_ta || 'Locality';
  }
}
