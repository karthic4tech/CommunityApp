import { Injectable, PLATFORM_ID, PendingTasks, TransferState, inject, makeStateKey } from '@angular/core';
import { isPlatformBrowser, isPlatformServer } from '@angular/common';
import { SupabaseService } from './supabase.service';

export interface JobCategory {
  id: string;
  name_en: string;
  name_ta: string;
  slug: string;
}

export interface PublishedJob {
  id: string;
  title: string;
  company_name: string;
  description: string;
  location: string;
  contact_phone: string | null;
  contact_email: string | null;
  published_at: string | null;
  job_categories: Pick<JobCategory, 'name_en' | 'name_ta' | 'slug'>;
}

export interface CreateJobInput {
  category_id: string;
  posted_by: string;
  title: string;
  company_name: string;
  description: string;
  location: string;
  contact_phone: string | null;
  contact_email: string | null;
  status: 'pending_review';
}

export interface AdminJob extends Omit<PublishedJob, 'published_at'> {
  category_id: string;
  posted_by: string;
  status: 'pending_review';
  created_at: string;
  contact_phone: string | null;
  contact_email: string | null;
  published_at: string | null;
}

export type JobReviewDecision = 'approve' | 'request_changes' | 'reject';

@Injectable({ providedIn: 'root' })
export class JobService {
  private readonly supabase = inject(SupabaseService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly transferState = inject(TransferState);
  private readonly publishedJobsKey = makeStateKey<PublishedJob[]>('cdm360.public-published-jobs.v1');
  private publishedJobsRequest?: Promise<PublishedJob[]>;

  async categories(): Promise<JobCategory[]> {
    const { data, error } = await this.supabase.client
      .from('job_categories')
      .select('id,name_en,name_ta,slug')
      .eq('is_active', true)
      .order('sort_order')
      .returns<JobCategory[]>();
    if (error) {
      if (error.code === 'PGRST205' || error.code === '42P01') {
        throw new Error('Job categories are not configured yet. Apply migration 20261113100000_jobs.sql in Supabase, then refresh this page.');
      }
      throw new Error(`Unable to load job categories: ${error.message}`);
    }
    return data ?? [];
  }

  publishedJobs(): Promise<PublishedJob[]> {
    if (this.publishedJobsRequest) return this.publishedJobsRequest;
    if (isPlatformBrowser(this.platformId) && this.transferState.hasKey(this.publishedJobsKey)) {
      const transferred = this.transferState.get(this.publishedJobsKey, []);
      this.transferState.remove(this.publishedJobsKey);
      return Promise.resolve(transferred);
    }
    const finishTask = isPlatformServer(this.platformId) ? this.pendingTasks.add() : () => undefined;
    this.publishedJobsRequest = this.loadPublishedJobs().then((jobs) => {
      if (isPlatformServer(this.platformId)) this.transferState.set(this.publishedJobsKey, jobs);
      return jobs;
    }).finally(() => { finishTask(); this.publishedJobsRequest = undefined; });
    return this.publishedJobsRequest;
  }

  async publishedJobById(id: string): Promise<PublishedJob | null> {
    const { data, error } = await this.supabase.client.from('jobs')
      .select('id,title,company_name,description,location,contact_phone,contact_email,published_at,job_categories!inner(name_en,name_ta,slug)')
      .eq('id', id)
      .eq('status', 'published')
      .maybeSingle<PublishedJob>();
    if (error) throw new Error('Unable to load this job posting.');
    return data;
  }

  private async loadPublishedJobs(): Promise<PublishedJob[]> {
    const { data, error } = await this.supabase.client.from('jobs')
      .select('id,title,company_name,description,location,contact_phone,contact_email,published_at,job_categories!inner(name_en,name_ta,slug)')
      .eq('status', 'published')
      .order('published_at', { ascending: false, nullsFirst: false })
      .returns<PublishedJob[]>();
    if (error) {
      if (error.code === 'PGRST205' || error.code === '42P01') {
        throw new Error('The jobs directory is not configured yet. Apply migration 20261113100000_jobs.sql, then refresh this page.');
      }
      throw new Error('Unable to load published jobs.');
    }
    return data ?? [];
  }

  async create(input: CreateJobInput): Promise<void> {
    const { error } = await this.supabase.client.from('jobs').insert(input);
    if (error) throw new Error(error.message || 'Unable to post this job.');
  }

  async pendingForReview(): Promise<AdminJob[]> {
    const { data, error } = await this.supabase.client.from('jobs')
      .select('id,category_id,posted_by,title,company_name,description,location,contact_phone,contact_email,status,review_notes,created_at,published_at,job_categories!inner(name_en,name_ta,slug)')
      .eq('status', 'pending_review')
      .order('created_at', { ascending: true })
      .returns<AdminJob[]>();
    if (error) throw new Error('Unable to load pending job postings.');
    return data ?? [];
  }

  async review(
    jobId: string,
    decision: JobReviewDecision,
    notes: string,
    reviewerId: string,
  ): Promise<void> {
    const status = decision === 'approve'
      ? 'published'
      : decision === 'request_changes' ? 'changes_requested' : 'rejected';
    const { data, error } = await this.supabase.client.from('jobs')
      .update({
        status,
        review_notes: notes.trim() || null,
        reviewed_by: reviewerId,
        reviewed_at: new Date().toISOString(),
        ...(decision === 'approve' ? { published_at: new Date().toISOString() } : {}),
      })
      .eq('id', jobId)
      .eq('status', 'pending_review')
      .select('id')
      .maybeSingle();
    if (error) throw new Error('Unable to save the job review decision.');
    if (!data) throw new Error('This job is no longer awaiting review. Refresh the queue and try again.');
  }
}
