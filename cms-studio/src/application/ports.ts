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
  User,
} from '../domain/models.ts';

export interface AuthSessionPort {
  getToken(): string | null;
  setToken(token: string): void;
  clearToken(): void;
}

export interface CmsGatewayPort {
  readonly apiBase: string;
  checkHealth(): Promise<HealthResponse>;
  login(email: string, password: string): Promise<AuthTokenResponse>;
  getMe(): Promise<User>;
  changePassword(currentPassword: string, newPassword: string): Promise<void>;

  getMetrics(period: MetricsPeriod, scope: MetricsScope): Promise<MetricsDashboard>;
  exportMetricsCsv(period: MetricsPeriod, scope: MetricsScope): Promise<string>;

  listAdminPosts(status?: PostStatus | ''): Promise<BlogPost[]>;
  getAdminPost(postId: string): Promise<BlogPost>;
  savePost(payload: PostUpsertPayload, postId?: string): Promise<BlogPost>;
  transitionPostStatus(postId: string, status: PostStatus): Promise<BlogPost>;
  deletePost(postId: string): Promise<void>;

  listMedia(): Promise<MediaAsset[]>;
  uploadMedia(file: File): Promise<MediaAsset>;
  deleteMedia(assetId: string): Promise<void>;

  getAdminLanding(): Promise<PortfolioPayload>;
  updateProfile(profile: LandingProfile): Promise<LandingProfile>;
  upsertSectionItem(
    section: LandingSectionName,
    payload: Record<string, unknown>,
    itemId?: string
  ): Promise<Record<string, unknown>>;
  deleteSectionItem(section: LandingSectionName, itemId: string): Promise<void>;
  reorderSectionItems(section: LandingSectionName, orderedIds: string[]): Promise<void>;
  syncSnapshots(): Promise<{ portfolio_snapshot: string; blog_posts_snapshot: string }>;
}
