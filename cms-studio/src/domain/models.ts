export type UserRole = 'admin' | 'editor';

export interface User {
  id: string;
  email: string;
  username: string;
  display_name: string;
  role: UserRole;
  tenant_id: string;
  is_active: boolean;
  created_at: string | null;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export type PostStatus = 'draft' | 'review' | 'published' | 'archived';

export type ContentBlockType =
  | 'paragraph'
  | 'h2'
  | 'h3'
  | 'code'
  | 'callout'
  | 'list'
  | 'quote'
  | 'image'
  | 'divider';

export interface ContentBlock {
  id?: string;
  type: ContentBlockType;
  text?: string;
  ordered?: boolean;
  items?: string[];
  language?: string;
  filename?: string;
  highlight_lines?: number[];
  show_line_numbers?: boolean;
  caption?: string;
  code?: string;
  variant?: string;
  tone?: string;
  title?: string;
  cite?: string;
  author?: string;
  url?: string;
  alt?: string;
  images?: Array<Record<string, unknown>>;
}

export interface BlogPost {
  id: string;
  tenant_id?: string;
  slug: string;
  title: string;
  excerpt: string;
  content_markdown: string;
  blocks: ContentBlock[];
  category: string;
  tags: string[];
  status: PostStatus;
  cover_image: string;
  author: string;
  reading_time_min: number;
  show_toc: boolean;
  seo_title: string;
  seo_description: string;
  published_at: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface PostUpsertPayload {
  id?: string;
  slug?: string;
  title: string;
  excerpt: string;
  content_markdown: string;
  blocks: ContentBlock[];
  category: string;
  tags: string[];
  cover_image: string;
  author: string;
  show_toc: boolean;
  seo_title: string;
  seo_description: string;
  status?: PostStatus;
}

export interface LandingProfile {
  eyebrow: string;
  hero_title: string;
  hero_accent: string;
  hero_lede: string;
  manifesto_kicker: string;
  manifesto_title: string;
  manifesto_accent: string;
  manifesto_body: string;
  certificates_folder_url: string;
  github_url: string;
  email: string;
}

export interface SkillItem {
  id: string;
  name: string;
  category_label: string;
  icon_url: string;
  sort_order: number;
  visible: boolean;
}

export interface RepoLink {
  label: string;
  url: string;
}

export interface ProjectItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  summary: string;
  category_tag: string;
  stack_tags: string[];
  art_theme: string;
  cover_image: string;
  repo_links: RepoLink[];
  demo_url: string;
  detail_url: string;
  featured: boolean;
  sort_order: number;
  visible: boolean;
}

export interface EventItem {
  id: string;
  slug: string;
  title: string;
  location_year: string;
  badge: string;
  summary: string;
  image_url: string;
  detail_url: string;
  sort_order: number;
  visible: boolean;
}

export interface CredentialItem {
  id: string;
  year: string;
  title: string;
  issuer: string;
  url: string;
  sort_order: number;
  visible: boolean;
}

export type LandingSectionName = 'skills' | 'projects' | 'events' | 'credentials';

export interface PortfolioPayload {
  profile: LandingProfile;
  skills: SkillItem[];
  projects: ProjectItem[];
  events: EventItem[];
  credentials: CredentialItem[];
  recent_posts: Array<Partial<BlogPost>>;
}

export interface MediaAsset {
  id: string;
  filename: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  storage_key: string;
  public_url: string;
  created_at: string | null;
}

export type MetricsPeriod = '1d' | '7d' | '14d' | '30d' | '90d' | '1y';
export type MetricsScope = 'all' | 'blog' | 'project' | 'event' | 'landing';

export interface DailyTrafficPoint {
  date: string;
  views: number;
  unique_visitors: number;
  avg_dwell_sec: number;
}

export interface SectionMetricBreakdown {
  content_type: string;
  views: number;
  unique_visitors: number;
  avg_dwell_sec: number;
  bounce_rate: number;
}

export interface ContentMetricRow {
  content_type: string;
  content_slug: string;
  title: string;
  views: number;
  unique_visitors: number;
  avg_dwell_sec: number;
  bounce_rate: number;
}

export interface MetricsDashboard {
  period: MetricsPeriod;
  total_views: number;
  unique_visitors: number;
  avg_dwell_sec: number;
  bounce_rate: number;
  daily_traffic: DailyTrafficPoint[];
  section_breakdown: SectionMetricBreakdown[];
  top_content: ContentMetricRow[];
}

export interface HealthResponse {
  status: string;
  version: string;
}

export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
}
