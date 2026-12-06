import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe, DOCUMENT } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { AdminJob, JobReviewDecision, JobService } from '../core/services/job.service';

@Component({
  selector: 'app-admin-job-review',
  imports: [DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="review-page" aria-labelledby="job-review-title" [attr.aria-busy]="loading() || savingId() !== null">
      <header class="page-header">
        <div>
          <a class="back-link" routerLink="/admin">← Admin dashboard</a>
          <p class="eyebrow">MODERATION</p>
          <h1 id="job-review-title">Job posting review</h1>
          <p class="intro">Review community job posts before they are published.</p>
        </div>
        <button type="button" class="secondary" (click)="load()" [disabled]="loading()">Refresh queue</button>
      </header>

      @if (loading()) {
        <p class="state" role="status">Loading pending job postings…</p>
      } @else if (error(); as message) {
        <div class="state"><p role="alert">{{ message }}</p><button type="button" (click)="load()">Try again</button></div>
      } @else if (!jobs().length) {
        <p class="state" role="status">No job postings are awaiting review.</p>
      } @else {
        <p class="queue-count" role="status">{{ jobs().length }} job{{ jobs().length === 1 ? '' : 's' }} awaiting review</p>
        <div class="job-list">
          @for (job of jobs(); track job.id) {
            <article class="job-card" [attr.aria-labelledby]="'job-title-' + job.id">
              <div class="job-heading">
                <div>
                  <h2 [id]="'job-title-' + job.id">{{ job.title }}</h2>
                  <p class="meta">{{ job.company_name }} · {{ job.job_categories.name_en }} / {{ job.job_categories.name_ta }} · {{ job.location }}</p>
                </div>
                <span class="status">Pending review</span>
              </div>
              <p class="description">{{ job.description }}</p>
              <dl class="contacts">
                @if (job.contact_phone) { <div><dt>Phone</dt><dd>{{ job.contact_phone }}</dd></div> }
                @if (job.contact_email) { <div><dt>Email</dt><dd>{{ job.contact_email }}</dd></div> }
                <div><dt>Submitted</dt><dd>{{ job.created_at | date:'medium' }}</dd></div>
                <div><dt>Posted by account</dt><dd>{{ job.posted_by }}</dd></div>
                <div><dt>Job reference</dt><dd>{{ job.id }}</dd></div>
              </dl>
              <label [for]="'notes-' + job.id">Review notes <span>(required for changes or rejection)</span></label>
              <textarea [id]="'notes-' + job.id" #notes rows="3" maxlength="2000" [disabled]="savingId() === job.id" placeholder="Explain requested changes or why this post is rejected"></textarea>
              @if (actionError()?.id === job.id) { <p class="error" role="alert">{{ actionError()?.message }}</p> }
              <div class="actions">
                <button type="button" class="approve" [disabled]="savingId() !== null" (click)="decide(job, 'approve', notes.value)">Approve and publish</button>
                <button type="button" class="request" [disabled]="savingId() !== null" (click)="decide(job, 'request_changes', notes.value)">Request changes</button>
                <button type="button" class="reject" [disabled]="savingId() !== null" (click)="decide(job, 'reject', notes.value)">Reject</button>
              </div>
            </article>
          }
        </div>
      }
    </section>
  `,
  styles: `
    :host { display:block; padding:1.5rem 0 2.5rem; }
    .review-page { display:grid; gap:1rem; width:min(var(--cdm-content-width), calc(100% - 2 * var(--cdm-page-gutter))); margin-inline:auto; color:var(--cdm-navy); }
    .page-header { display:flex; align-items:flex-start; justify-content:space-between; gap:1rem; padding:clamp(1.25rem,4vw,2rem); border:1px solid var(--cdm-border); border-radius:var(--cdm-radius-xl); background:var(--cdm-green-soft); }
    .back-link { display:inline-flex; align-items:center; min-height:44px; color:var(--cdm-royal-blue); }
    .eyebrow { margin:0 0 .35rem; color:var(--cdm-muted); font-size:.72rem; font-weight:800; letter-spacing:.12em; }
    h1 { margin:0; color:var(--cdm-navy-deep); font-size:clamp(1.7rem,4vw,2.4rem); }
    .intro,.meta,.description { color:var(--cdm-muted); line-height:1.7; }
    .secondary,.state button,.actions button { min-height:44px; padding:.6rem .85rem; border:1px solid var(--cdm-border); border-radius:9px; background:#fff; color:var(--cdm-royal-blue); font:inherit; font-weight:700; cursor:pointer; }
    .secondary:disabled,.actions button:disabled { opacity:.6; cursor:wait; }
    .queue-count { margin:0; color:var(--cdm-muted); font-weight:700; }
    .job-list { display:grid; gap:1rem; }
    .job-card,.state { padding:1.25rem; border:1px solid var(--cdm-border); border-radius:var(--cdm-radius-lg); background:#fff; }
    .job-heading { display:flex; align-items:flex-start; justify-content:space-between; gap:1rem; }
    h2 { margin:0; color:var(--cdm-navy); font-size:1.2rem; }
    .meta { margin:.35rem 0 0; }
    .status { flex:none; padding:.3rem .6rem; border-radius:999px; color:#875900; background:#fff4d6; font-size:.78rem; font-weight:700; }
    .description { white-space:pre-wrap; overflow-wrap:anywhere; }
    .contacts { display:flex; flex-wrap:wrap; gap:.5rem 1.5rem; margin:0 0 1rem; }
    .contacts div { min-width:0; }
    dt { color:var(--cdm-muted); font-size:.75rem; font-weight:700; }
    dd { margin:0; overflow-wrap:anywhere; }
    label { display:block; margin-bottom:.35rem; font-weight:700; }
    label span { color:var(--cdm-muted); font-size:.82rem; font-weight:400; }
    textarea { box-sizing:border-box; width:100%; min-height:80px; padding:.7rem; border:1px solid var(--cdm-border); border-radius:9px; color:var(--cdm-navy); font:inherit; resize:vertical; }
    .actions { display:flex; flex-wrap:wrap; gap:.6rem; margin-top:.75rem; }
    .actions .approve { border-color:#087f6b; color:#fff; background:#087f6b; }
    .actions .request { border-color:var(--cdm-royal-blue); }
    .actions .reject { border-color:#c92a2a; color:#a61f1f; }
    .error { color:#a61f1f; }
    :is(a,button,textarea):focus-visible { outline:3px solid var(--cdm-royal-blue); outline-offset:3px; }
    @media(max-width:600px) { .page-header,.job-heading { flex-direction:column; }.page-header > button { width:100%; }.actions { flex-direction:column; }.actions button { width:100%; min-height:48px; } }
  `,
})
export class AdminJobReviewComponent implements OnInit {
  private readonly jobsService = inject(JobService);
  private readonly auth = inject(AuthService);
  private readonly document = inject(DOCUMENT);
  protected readonly jobs = signal<AdminJob[]>([]);
  protected readonly loading = signal(true);
  protected readonly savingId = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly actionError = signal<{ id: string; message: string } | null>(null);

  ngOnInit(): void { void this.load(); }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.jobs.set(await this.jobsService.pendingForReview());
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Unable to load pending job postings.');
    } finally {
      this.loading.set(false);
    }
  }

  protected async decide(job: AdminJob, decision: JobReviewDecision, notes: string): Promise<void> {
    const cleanNotes = notes.trim();
    if (decision !== 'approve' && !cleanNotes) {
      this.actionError.set({ id: job.id, message: 'Add review notes before requesting changes or rejecting this job.' });
      return;
    }
    if (!this.auth.user()?.id) {
      this.actionError.set({ id: job.id, message: 'Your admin session expired. Sign in again before reviewing jobs.' });
      return;
    }
    if (decision !== 'approve' && !this.document.defaultView?.confirm(
      decision === 'reject' ? 'Reject this job posting?' : 'Request changes for this job posting?',
    )) return;

    this.savingId.set(job.id);
    this.actionError.set(null);
    try {
      await this.jobsService.review(job.id, decision, cleanNotes, this.auth.user()!.id);
      await this.load();
    } catch (error) {
      this.actionError.set({
        id: job.id,
        message: error instanceof Error ? error.message : 'Unable to save the review decision.',
      });
    } finally {
      this.savingId.set(null);
    }
  }
}
