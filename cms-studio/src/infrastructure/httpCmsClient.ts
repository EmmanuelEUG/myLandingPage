import type { AuthSessionPort, CmsGatewayPort } from '../application/ports.ts';
import type {
  AuthTokenResponse,
  BlogPost,
  HealthResponse,
  LandingProfile,
  LandingSectionName,
  MediaAsset,
  MetricsDashboard,
  MetricsPeriod,
  MetricsScope,
  PortfolioPayload,
  PostStatus,
  PostUpsertPayload,
  ProblemDetails,
  User,
} from '../domain/models.ts';

export class CmsApiError extends Error {
  readonly status: number;
  readonly title: string;
  readonly detail: string;

  constructor(status: number, title: string, detail: string) {
    super(detail || title || `HTTP ${status}`);
    this.name = 'CmsApiError';
    this.status = status;
    this.title = title;
    this.detail = detail;
  }
}

export interface HttpCmsGatewayOptions {
  apiBase?: string;
  session: AuthSessionPort;
  onUnauthorized?: () => void;
}

export class HttpCmsGateway implements CmsGatewayPort {
  readonly apiBase: string;
  private readonly session: AuthSessionPort;
  private readonly onUnauthorized?: () => void;

  constructor(options: HttpCmsGatewayOptions) {
    this.apiBase = (options.apiBase || 'http://localhost:8080').replace(/\/+$/, '');
    this.session = options.session;
    this.onUnauthorized = options.onUnauthorized;
  }

  private buildHeaders(withAuth: boolean, extra: Record<string, string> = {}): Headers {
    const headers = new Headers(extra);
    if (withAuth) {
      const token = this.session.getToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    }
    return headers;
  }

  private async handleResponse<T>(
    response: Response,
    options: { allowUnauthorizedHook?: boolean; asText?: boolean } = {}
  ): Promise<T> {
    if (response.status === 401 && options.allowUnauthorizedHook !== false) {
      this.session.clearToken();
      this.onUnauthorized?.();
    }

    if (!response.ok) {
      let title = response.statusText || 'Error';
      let detail = `Error HTTP ${response.status}`;
      try {
        const problem = (await response.json()) as ProblemDetails;
        if (problem.title) title = problem.title;
        if (problem.detail) detail = problem.detail;
      } catch {
        // Fallback when body isn't JSON
      }
      throw new CmsApiError(response.status, title, detail);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    if (options.asText) {
      return (await response.text()) as T;
    }

    return (await response.json()) as T;
  }

  private async requestJson<T>(
    path: string,
    init: RequestInit = {},
    auth = true,
    allowUnauthorizedHook = true
  ): Promise<T> {
    const headers = this.buildHeaders(auth, {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    });
    const response = await fetch(`${this.apiBase}${path}`, {
      ...init,
      headers,
    });
    return this.handleResponse<T>(response, { allowUnauthorizedHook });
  }

  async checkHealth(): Promise<HealthResponse> {
    return this.requestJson<HealthResponse>('/api/v1/health', { method: 'GET' }, false, false);
  }

  async login(email: string, password: string): Promise<AuthTokenResponse> {
    const data = await this.requestJson<AuthTokenResponse>(
      '/api/v1/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      false,
      false
    );
    this.session.setToken(data.access_token);
    return data;
  }

  async getMe(): Promise<User> {
    return this.requestJson<User>('/api/v1/auth/me', { method: 'GET' }, true, true);
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await this.requestJson<{ status: string }>(
      '/api/v1/auth/password',
      {
        method: 'PATCH',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      },
      true,
      false
    );
  }

  async getMetrics(period: MetricsPeriod, scope: MetricsScope): Promise<MetricsDashboard> {
    const query = new URLSearchParams({ period, scope });
    return this.requestJson<MetricsDashboard>(`/api/v1/admin/metrics?${query.toString()}`);
  }

  async exportMetricsCsv(period: MetricsPeriod, scope: MetricsScope): Promise<string> {
    const query = new URLSearchParams({ period, scope });
    const response = await fetch(`${this.apiBase}/api/v1/admin/metrics/export.csv?${query.toString()}`, {
      method: 'GET',
      headers: this.buildHeaders(true),
    });
    return this.handleResponse<string>(response, { asText: true });
  }

  async listAdminPosts(status: PostStatus | '' = ''): Promise<BlogPost[]> {
    const query = new URLSearchParams({ limit: '100' });
    if (status) query.set('status', status);
    return this.requestJson<BlogPost[]>(`/api/v1/admin/posts?${query.toString()}`);
  }

  async getAdminPost(postId: string): Promise<BlogPost> {
    return this.requestJson<BlogPost>(`/api/v1/admin/posts/${encodeURIComponent(postId)}`);
  }

  async savePost(payload: PostUpsertPayload, postId?: string): Promise<BlogPost> {
    if (postId) {
      return this.requestJson<BlogPost>(`/api/v1/admin/posts/${encodeURIComponent(postId)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    }
    return this.requestJson<BlogPost>('/api/v1/admin/posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async transitionPostStatus(postId: string, status: PostStatus): Promise<BlogPost> {
    return this.requestJson<BlogPost>(
      `/api/v1/admin/posts/${encodeURIComponent(postId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    );
  }

  async deletePost(postId: string): Promise<void> {
    await this.requestJson<void>(`/api/v1/admin/posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
    });
  }

  async listMedia(): Promise<MediaAsset[]> {
    return this.requestJson<MediaAsset[]>('/api/v1/admin/media?limit=100');
  }

  async uploadMedia(file: File): Promise<MediaAsset> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await fetch(`${this.apiBase}/api/v1/admin/media`, {
      method: 'POST',
      headers: this.buildHeaders(true),
      body: formData,
    });
    return this.handleResponse<MediaAsset>(response);
  }

  async deleteMedia(assetId: string): Promise<void> {
    await this.requestJson<void>(`/api/v1/admin/media/${encodeURIComponent(assetId)}`, {
      method: 'DELETE',
    });
  }

  async getAdminLanding(): Promise<PortfolioPayload> {
    return this.requestJson<PortfolioPayload>('/api/v1/admin/landing');
  }

  async updateProfile(profile: LandingProfile): Promise<LandingProfile> {
    return this.requestJson<LandingProfile>('/api/v1/admin/landing/profile', {
      method: 'PUT',
      body: JSON.stringify(profile),
    });
  }

  async upsertSectionItem(
    section: LandingSectionName,
    payload: Record<string, unknown>,
    itemId?: string
  ): Promise<Record<string, unknown>> {
    if (itemId) {
      return this.requestJson<Record<string, unknown>>(
        `/api/v1/admin/landing/${encodeURIComponent(section)}/${encodeURIComponent(itemId)}`,
        {
          method: 'PUT',
          body: JSON.stringify(payload),
        }
      );
    }
    return this.requestJson<Record<string, unknown>>(
      `/api/v1/admin/landing/${encodeURIComponent(section)}`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async deleteSectionItem(section: LandingSectionName, itemId: string): Promise<void> {
    await this.requestJson<void>(
      `/api/v1/admin/landing/${encodeURIComponent(section)}/${encodeURIComponent(itemId)}`,
      { method: 'DELETE' }
    );
  }

  async reorderSectionItems(section: LandingSectionName, orderedIds: string[]): Promise<void> {
    await this.requestJson<void>(
      `/api/v1/admin/landing/${encodeURIComponent(section)}/reorder`,
      {
        method: 'PATCH',
        body: JSON.stringify({ ordered_ids: orderedIds }),
      }
    );
  }

  async syncSnapshots(): Promise<{ portfolio_snapshot: string; blog_posts_snapshot: string }> {
    return this.requestJson<{ portfolio_snapshot: string; blog_posts_snapshot: string }>(
      '/api/v1/admin/snapshot/sync',
      { method: 'POST' }
    );
  }
}
