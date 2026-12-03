import { useEffect, useState, type FormEvent } from 'react';
import type { CmsGatewayPort } from '../../application/ports.ts';
import type {
  CredentialItem,
  EventItem,
  LandingProfile,
  LandingSectionName,
  ProjectItem,
  RepoLink,
  SkillItem,
} from '../../domain/models.ts';
import { slugify } from '../../domain/validators.ts';
import { MediaUploader } from '../components/MediaUploader.tsx';
import { useLandingManager } from '../hooks/useLandingManager.ts';

export interface LandingManagerViewProps {
  gateway: CmsGatewayPort;
}

type ManagerTab = 'profile' | LandingSectionName;

const TAB_LIST: Array<{ id: ManagerTab; label: string }> = [
  { id: 'profile', label: 'Perfil & Manifiesto' },
  { id: 'skills', label: 'Lenguajes / Skills' },
  { id: 'projects', label: 'Proyectos' },
  { id: 'events', label: 'Eventos' },
  { id: 'credentials', label: 'Certificaciones' },
];

const ART_THEMES = [
  '',
  'naskob',
  'neural',
  'vault',
  'telemetry',
  'grid',
  'orbit',
  'shield',
  'mesh',
];

function emptySkill(): Omit<SkillItem, 'id' | 'sort_order'> & { id?: string } {
  return { name: '', category_label: '', icon_url: '', visible: true };
}

function emptyProject(): Omit<ProjectItem, 'id' | 'sort_order' | 'stack_tags'> & {
  id?: string;
  stackTagsText: string;
} {
  return {
    slug: '',
    title: '',
    subtitle: '',
    summary: '',
    category_tag: '',
    stackTagsText: '',
    art_theme: '',
    cover_image: '',
    repo_links: [],
    demo_url: '',
    detail_url: '',
    featured: false,
    visible: true,
  };
}

function emptyEvent(): Omit<EventItem, 'id' | 'sort_order'> & { id?: string } {
  return {
    slug: '',
    title: '',
    location_year: '',
    badge: '',
    summary: '',
    image_url: '',
    detail_url: '',
    visible: true,
  };
}

function emptyCredential(): Omit<CredentialItem, 'id' | 'sort_order'> & { id?: string } {
  return { year: '2026', title: '', issuer: '', url: '', visible: true };
}

export function LandingManagerView({ gateway }: LandingManagerViewProps) {
  const {
    portfolio,
    loading,
    saving,
    error,
    notice,
    saveProfile,
    saveSectionItem,
    deleteSectionItem,
    moveSectionItem,
    syncSnapshots,
  } = useLandingManager(gateway);

  const [tab, setTab] = useState<ManagerTab>('profile');
  const [profileForm, setProfileForm] = useState<LandingProfile | null>(null);
  const [skillForm, setSkillForm] = useState(emptySkill);
  const [projectForm, setProjectForm] = useState(emptyProject);
  const [eventForm, setEventForm] = useState(emptyEvent);
  const [credForm, setCredForm] = useState(emptyCredential);

  useEffect(() => {
    if (portfolio?.profile) {
      setProfileForm(portfolio.profile);
    }
  }, [portfolio]);

  if (loading && !portfolio) {
    return (
      <div className="glass-card">
        <span className="mono-label">Cargando secciones del portafolio...</span>
      </div>
    );
  }

  async function handleProfileSubmit(e: FormEvent) {
    e.preventDefault();
    if (!profileForm) return;
    await saveProfile(profileForm);
  }

  async function handleSkillSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await saveSectionItem(
      'skills',
      {
        name: skillForm.name.trim(),
        category_label: skillForm.category_label.trim(),
        icon_url: skillForm.icon_url.trim(),
        visible: skillForm.visible,
      },
      skillForm.id
    );
    if (ok) setSkillForm(emptySkill());
  }

  async function handleProjectSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanSlug = projectForm.slug.trim() || slugify(projectForm.title);
    const cleanDetailUrl =
      projectForm.detail_url.trim() || (cleanSlug ? `projects/view.html?slug=${cleanSlug}` : '');
    const stack_tags = projectForm.stackTagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const repo_links: RepoLink[] = projectForm.repo_links
      .map((r) => ({ label: r.label.trim() || 'GitHub', url: r.url.trim() }))
      .filter((r) => r.url);

    const ok = await saveSectionItem(
      'projects',
      {
        slug: cleanSlug,
        title: projectForm.title.trim(),
        subtitle: projectForm.subtitle.trim(),
        summary: projectForm.summary.trim(),
        category_tag: projectForm.category_tag.trim(),
        stack_tags,
        art_theme: projectForm.art_theme.trim(),
        cover_image: projectForm.cover_image.trim(),
        repo_links,
        demo_url: projectForm.demo_url.trim(),
        detail_url: cleanDetailUrl,
        featured: projectForm.featured,
        visible: projectForm.visible,
      },
      projectForm.id
    );
    if (ok) setProjectForm(emptyProject());
  }

  async function handleEventSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanSlug = eventForm.slug.trim() || slugify(eventForm.title);
    const cleanDetailUrl =
      eventForm.detail_url.trim() || (cleanSlug ? `events/view.html?slug=${cleanSlug}` : '');
    const ok = await saveSectionItem(
      'events',
      {
        slug: cleanSlug,
        title: eventForm.title.trim(),
        location_year: eventForm.location_year.trim(),
        badge: eventForm.badge.trim(),
        summary: eventForm.summary.trim(),
        image_url: eventForm.image_url.trim(),
        detail_url: cleanDetailUrl,
        visible: eventForm.visible,
      },
      eventForm.id
    );
    if (ok) setEventForm(emptyEvent());
  }

  async function handleCredSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await saveSectionItem(
      'credentials',
      {
        year: credForm.year.trim(),
        title: credForm.title.trim(),
        issuer: credForm.issuer.trim(),
        url: credForm.url.trim(),
        visible: credForm.visible,
      },
      credForm.id
    );
    if (ok) setCredForm(emptyCredential());
  }

  const skills = portfolio?.skills ?? [];
  const projects = portfolio?.projects ?? [];
  const events = portfolio?.events ?? [];
  const credentials = portfolio?.credentials ?? [];

  return (
    <div>
      <div
        className="glass-card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
          marginBottom: '1.15rem',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
          {TAB_LIST.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`btn btn-sm ${tab === item.id ? 'btn-primary' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="btn btn-pink btn-sm"
          disabled={saving}
          onClick={() => void syncSnapshots()}
        >
          {saving ? 'Sincronizando...' : 'Sincronizar snapshots JSON ↻'}
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-ok">{notice}</div>}

      {tab === 'profile' && profileForm && (
        <form className="glass-card" onSubmit={(e) => void handleProfileSubmit(e)}>
          <div className="mono-label" style={{ marginBottom: '0.9rem' }}>
            Hero, Manifiesto & Enlaces de Contacto
          </div>
          <div className="split-2">
            <div className="field">
              <label>Eyebrow Hero</label>
              <input
                className="input"
                value={profileForm.eyebrow}
                onChange={(e) => setProfileForm({ ...profileForm, eyebrow: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Email de contacto</label>
              <input
                className="input"
                value={profileForm.email}
                onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Título Hero</label>
              <input
                className="input"
                value={profileForm.hero_title}
                onChange={(e) => setProfileForm({ ...profileForm, hero_title: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Acento Hero (gradiente)</label>
              <input
                className="input"
                value={profileForm.hero_accent}
                onChange={(e) => setProfileForm({ ...profileForm, hero_accent: e.target.value })}
              />
            </div>
          </div>
          <div className="field">
            <label>Subtítulo Hero (lede)</label>
            <textarea
              className="textarea"
              value={profileForm.hero_lede}
              onChange={(e) => setProfileForm({ ...profileForm, hero_lede: e.target.value })}
            />
          </div>
          <div className="split-2">
            <div className="field">
              <label>Kicker Manifiesto</label>
              <input
                className="input"
                value={profileForm.manifesto_kicker}
                onChange={(e) => setProfileForm({ ...profileForm, manifesto_kicker: e.target.value })}
              />
            </div>
            <div className="field">
              <label>GitHub URL</label>
              <input
                className="input"
                value={profileForm.github_url}
                onChange={(e) => setProfileForm({ ...profileForm, github_url: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Título Manifiesto</label>
              <input
                className="input"
                value={profileForm.manifesto_title}
                onChange={(e) => setProfileForm({ ...profileForm, manifesto_title: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Acento Manifiesto</label>
              <input
                className="input"
                value={profileForm.manifesto_accent}
                onChange={(e) => setProfileForm({ ...profileForm, manifesto_accent: e.target.value })}
              />
            </div>
          </div>
          <div className="field">
            <label>Cuerpo Manifiesto</label>
            <textarea
              className="textarea"
              value={profileForm.manifesto_body}
              onChange={(e) => setProfileForm({ ...profileForm, manifesto_body: e.target.value })}
            />
          </div>
          <div className="field">
            <label>URL Carpeta de Certificados (Drive)</label>
            <input
              className="input"
              value={profileForm.certificates_folder_url}
              onChange={(e) =>
                setProfileForm({ ...profileForm, certificates_folder_url: e.target.value })
              }
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            Guardar perfil y manifiesto
          </button>
        </form>
      )}

      {tab === 'skills' && (
        <div className="posts-workspace">
          <div className="glass-card">
            <div className="mono-label" style={{ marginBottom: '0.8rem' }}>
              Lenguajes ({skills.length})
            </div>
            <div className="posts-sidebar-scroll">
            {skills.map((item, idx) => (
              <div key={item.id} className="posts-list-item">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{item.name}</strong>
                  <span className="badge">{item.visible ? 'Visible' : 'Oculto'}</span>
                </div>
                <div className="muted" style={{ fontSize: '0.78rem', margin: '0.25rem 0 0.5rem' }}>
                  {item.category_label}
                </div>
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={idx === 0 || saving}
                    onClick={() => void moveSectionItem('skills', skills.map((s) => s.id), idx, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={idx === skills.length - 1 || saving}
                    onClick={() => void moveSectionItem('skills', skills.map((s) => s.id), idx, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      setSkillForm({
                        id: item.id,
                        name: item.name,
                        category_label: item.category_label,
                        icon_url: item.icon_url,
                        visible: item.visible,
                      })
                    }
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={saving}
                    onClick={() => void deleteSectionItem('skills', item.id)}
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            ))}
            </div>
          </div>

          <form className="glass-card" onSubmit={(e) => void handleSkillSubmit(e)}>
            <div className="mono-label" style={{ marginBottom: '0.85rem' }}>
              {skillForm.id ? 'Editar Lenguaje / Skill' : 'Nuevo Lenguaje / Skill'}
            </div>
            <div className="split-2">
              <div className="field">
                <label>Nombre</label>
                <input
                  className="input"
                  required
                  value={skillForm.name}
                  onChange={(e) => setSkillForm({ ...skillForm, name: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Etiqueta de categoría</label>
                <input
                  className="input"
                  value={skillForm.category_label}
                  onChange={(e) => setSkillForm({ ...skillForm, category_label: e.target.value })}
                />
              </div>
            </div>
            <MediaUploader
              gateway={gateway}
              label="Ícono del lenguaje"
              value={skillForm.icon_url}
              onChange={(icon_url) => setSkillForm({ ...skillForm, icon_url })}
            />
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', marginBottom: '1rem' }}>
              <input
                type="checkbox"
                checked={skillForm.visible}
                onChange={(e) => setSkillForm({ ...skillForm, visible: e.target.checked })}
              />
              Visible en landing pública
            </label>
            <div style={{ display: 'flex', gap: '0.6rem' }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {skillForm.id ? 'Actualizar skill' : 'Agregar skill'}
              </button>
              {skillForm.id && (
                <button type="button" className="btn" onClick={() => setSkillForm(emptySkill())}>
                  Cancelar edición
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {tab === 'projects' && (
        <div className="posts-workspace">
          <div className="glass-card">
            <div className="mono-label" style={{ marginBottom: '0.8rem' }}>
              Proyectos ({projects.length})
            </div>
            <div className="posts-sidebar-scroll">
            {projects.map((item, idx) => (
              <div key={item.id} className="posts-list-item">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{item.title}</strong>
                  <span className="badge">{item.featured ? 'Destacado' : 'Extra'}</span>
                </div>
                <div className="muted" style={{ fontSize: '0.76rem', margin: '0.2rem 0 0.45rem' }}>
                  /{item.slug} · {item.visible ? 'Visible' : 'Oculto'}
                </div>
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={idx === 0 || saving}
                    onClick={() => void moveSectionItem('projects', projects.map((p) => p.id), idx, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={idx === projects.length - 1 || saving}
                    onClick={() => void moveSectionItem('projects', projects.map((p) => p.id), idx, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      setProjectForm({
                        id: item.id,
                        slug: item.slug,
                        title: item.title,
                        subtitle: item.subtitle,
                        summary: item.summary,
                        category_tag: item.category_tag,
                        stackTagsText: item.stack_tags.join(', '),
                        art_theme: item.art_theme,
                        cover_image: item.cover_image,
                        repo_links: item.repo_links,
                        demo_url: item.demo_url,
                        detail_url: item.detail_url,
                        featured: item.featured,
                        visible: item.visible,
                      })
                    }
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={saving}
                    onClick={() => void deleteSectionItem('projects', item.id)}
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            ))}
            </div>
          </div>

          <form className="glass-card" onSubmit={(e) => void handleProjectSubmit(e)}>
            <div className="mono-label" style={{ marginBottom: '0.85rem' }}>
              {projectForm.id ? 'Editar Proyecto' : 'Nuevo Proyecto'}
            </div>
            <div className="split-2">
              <div className="field">
                <label>Título</label>
                <input
                  className="input"
                  required
                  value={projectForm.title}
                  onChange={(e) => {
                    const title = e.target.value;
                    setProjectForm((prev) => ({
                      ...prev,
                      title,
                      slug: prev.id ? prev.slug : slugify(title),
                    }));
                  }}
                />
              </div>
              <div className="field">
                <label>Slug</label>
                <input
                  className="input"
                  value={projectForm.slug}
                  onChange={(e) => setProjectForm({ ...projectForm, slug: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Subtítulo</label>
                <input
                  className="input"
                  value={projectForm.subtitle}
                  onChange={(e) => setProjectForm({ ...projectForm, subtitle: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Etiqueta de categoría</label>
                <input
                  className="input"
                  value={projectForm.category_tag}
                  onChange={(e) => setProjectForm({ ...projectForm, category_tag: e.target.value })}
                />
              </div>
            </div>
            <div className="field">
              <label>Resumen</label>
              <textarea
                className="textarea"
                value={projectForm.summary}
                onChange={(e) => setProjectForm({ ...projectForm, summary: e.target.value })}
              />
            </div>
            <div className="split-2">
              <div className="field">
                <label>Stack (separado por coma)</label>
                <input
                  className="input"
                  value={projectForm.stackTagsText}
                  placeholder="Kotlin, Compose, FastAPI"
                  onChange={(e) => setProjectForm({ ...projectForm, stackTagsText: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Arte visual CSS (`art_theme`)</label>
                <select
                  className="select"
                  value={projectForm.art_theme}
                  onChange={(e) => setProjectForm({ ...projectForm, art_theme: e.target.value })}
                >
                  {ART_THEMES.map((theme) => (
                    <option key={theme || 'default'} value={theme}>
                      {theme || '(usar cover_image o arte genérico)'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <MediaUploader
              gateway={gateway}
              label="Imagen de portada del proyecto"
              value={projectForm.cover_image}
              onChange={(cover_image) => setProjectForm({ ...projectForm, cover_image })}
            />

            <div className="split-2">
              <div className="field">
                <label>Demo URL</label>
                <input
                  className="input"
                  value={projectForm.demo_url}
                  onChange={(e) => setProjectForm({ ...projectForm, demo_url: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Detalle URL (opcional; por defecto projects/view.html?slug=...)</label>
                <input
                  className="input"
                  value={projectForm.detail_url}
                  onChange={(e) => setProjectForm({ ...projectForm, detail_url: e.target.value })}
                />
              </div>
            </div>

            <div className="field">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label>Repositorios GitHub</label>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    setProjectForm({
                      ...projectForm,
                      repo_links: [...projectForm.repo_links, { label: 'GitHub', url: '' }],
                    })
                  }
                >
                  + Agregar repo
                </button>
              </div>
              {projectForm.repo_links.map((repo, idx) => (
                <div key={idx} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.4rem' }}>
                  <input
                    className="input"
                    style={{ flex: '1 1 110px', maxWidth: '160px' }}
                    placeholder="Etiqueta"
                    value={repo.label}
                    onChange={(e) => {
                      const copy = [...projectForm.repo_links];
                      copy[idx] = { ...copy[idx], label: e.target.value };
                      setProjectForm({ ...projectForm, repo_links: copy });
                    }}
                  />
                  <input
                    className="input"
                    style={{ flex: '2 1 190px' }}
                    placeholder="https://github.com/..."
                    value={repo.url}
                    onChange={(e) => {
                      const copy = [...projectForm.repo_links];
                      copy[idx] = { ...copy[idx], url: e.target.value };
                      setProjectForm({ ...projectForm, repo_links: copy });
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() =>
                      setProjectForm({
                        ...projectForm,
                        repo_links: projectForm.repo_links.filter((_, i) => i !== idx),
                      })
                    }
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', marginBottom: '1rem' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                <input
                  type="checkbox"
                  checked={projectForm.featured}
                  onChange={(e) => setProjectForm({ ...projectForm, featured: e.target.checked })}
                />
                Proyecto destacado
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                <input
                  type="checkbox"
                  checked={projectForm.visible}
                  onChange={(e) => setProjectForm({ ...projectForm, visible: e.target.checked })}
                />
                Visible en landing
              </label>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {projectForm.id ? 'Actualizar proyecto' : 'Agregar proyecto'}
              </button>
              {projectForm.id && (
                <button type="button" className="btn" onClick={() => setProjectForm(emptyProject())}>
                  Cancelar edición
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {tab === 'events' && (
        <div className="posts-workspace">
          <div className="glass-card">
            <div className="mono-label" style={{ marginBottom: '0.8rem' }}>
              Eventos ({events.length})
            </div>
            <div className="posts-sidebar-scroll">
            {events.map((item, idx) => (
              <div key={item.id} className="posts-list-item">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{item.title}</strong>
                  <span className="badge">{item.visible ? 'Visible' : 'Oculto'}</span>
                </div>
                <div className="muted" style={{ fontSize: '0.78rem', margin: '0.25rem 0 0.5rem' }}>
                  {item.location_year} {item.badge ? `· ${item.badge}` : ''}
                </div>
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={idx === 0 || saving}
                    onClick={() => void moveSectionItem('events', events.map((ev) => ev.id), idx, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={idx === events.length - 1 || saving}
                    onClick={() => void moveSectionItem('events', events.map((ev) => ev.id), idx, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      setEventForm({
                        id: item.id,
                        slug: item.slug,
                        title: item.title,
                        location_year: item.location_year,
                        badge: item.badge,
                        summary: item.summary,
                        image_url: item.image_url,
                        detail_url: item.detail_url,
                        visible: item.visible,
                      })
                    }
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={saving}
                    onClick={() => void deleteSectionItem('events', item.id)}
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            ))}
            </div>
          </div>

          <form className="glass-card" onSubmit={(e) => void handleEventSubmit(e)}>
            <div className="mono-label" style={{ marginBottom: '0.85rem' }}>
              {eventForm.id ? 'Editar Evento' : 'Nuevo Evento'}
            </div>
            <div className="split-2">
              <div className="field">
                <label>Título</label>
                <input
                  className="input"
                  required
                  value={eventForm.title}
                  onChange={(e) => {
                    const title = e.target.value;
                    setEventForm((prev) => ({
                      ...prev,
                      title,
                      slug: prev.id ? prev.slug : slugify(title),
                    }));
                  }}
                />
              </div>
              <div className="field">
                <label>Slug</label>
                <input
                  className="input"
                  value={eventForm.slug}
                  onChange={(e) => setEventForm({ ...eventForm, slug: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Lugar y año</label>
                <input
                  className="input"
                  placeholder="Chiapas, 2026"
                  value={eventForm.location_year}
                  onChange={(e) => setEventForm({ ...eventForm, location_year: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Insignia / Premio</label>
                <input
                  className="input"
                  placeholder="Mención Honorífica"
                  value={eventForm.badge}
                  onChange={(e) => setEventForm({ ...eventForm, badge: e.target.value })}
                />
              </div>
            </div>
            <div className="field">
              <label>Resumen</label>
              <textarea
                className="textarea"
                value={eventForm.summary}
                onChange={(e) => setEventForm({ ...eventForm, summary: e.target.value })}
              />
            </div>
            <MediaUploader
              gateway={gateway}
              label="Fotografía del evento"
              value={eventForm.image_url}
              onChange={(image_url) => setEventForm({ ...eventForm, image_url })}
            />
            <div className="field">
              <label>Detalle URL (opcional; por defecto events/view.html?slug=...)</label>
              <input
                className="input"
                value={eventForm.detail_url}
                onChange={(e) => setEventForm({ ...eventForm, detail_url: e.target.value })}
              />
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', marginBottom: '1rem' }}>
              <input
                type="checkbox"
                checked={eventForm.visible}
                onChange={(e) => setEventForm({ ...eventForm, visible: e.target.checked })}
              />
              Visible en landing pública
            </label>
            <div style={{ display: 'flex', gap: '0.6rem' }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {eventForm.id ? 'Actualizar evento' : 'Agregar evento'}
              </button>
              {eventForm.id && (
                <button type="button" className="btn" onClick={() => setEventForm(emptyEvent())}>
                  Cancelar edición
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {tab === 'credentials' && (
        <div className="posts-workspace">
          <div className="glass-card">
            <div className="mono-label" style={{ marginBottom: '0.8rem' }}>
              Certificaciones ({credentials.length})
            </div>
            <div className="posts-sidebar-scroll">
            {credentials.map((item, idx) => (
              <div key={item.id} className="posts-list-item">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{item.title}</strong>
                  <span className="badge">{item.year}</span>
                </div>
                <div className="muted" style={{ fontSize: '0.78rem', margin: '0.25rem 0 0.5rem' }}>
                  {item.issuer} · {item.visible ? 'Visible' : 'Oculto'}
                </div>
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={idx === 0 || saving}
                    onClick={() =>
                      void moveSectionItem('credentials', credentials.map((c) => c.id), idx, -1)
                    }
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={idx === credentials.length - 1 || saving}
                    onClick={() =>
                      void moveSectionItem('credentials', credentials.map((c) => c.id), idx, 1)
                    }
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      setCredForm({
                        id: item.id,
                        year: item.year,
                        title: item.title,
                        issuer: item.issuer,
                        url: item.url,
                        visible: item.visible,
                      })
                    }
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={saving}
                    onClick={() => void deleteSectionItem('credentials', item.id)}
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            ))}
            </div>
          </div>

          <form className="glass-card" onSubmit={(e) => void handleCredSubmit(e)}>
            <div className="mono-label" style={{ marginBottom: '0.85rem' }}>
              {credForm.id ? 'Editar Certificación' : 'Nueva Certificación'}
            </div>
            <div className="split-2">
              <div className="field">
                <label>Año</label>
                <input
                  className="input"
                  required
                  value={credForm.year}
                  onChange={(e) => setCredForm({ ...credForm, year: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Emisor</label>
                <input
                  className="input"
                  required
                  value={credForm.issuer}
                  onChange={(e) => setCredForm({ ...credForm, issuer: e.target.value })}
                />
              </div>
            </div>
            <div className="field">
              <label>Título del certificado</label>
              <input
                className="input"
                required
                value={credForm.title}
                onChange={(e) => setCredForm({ ...credForm, title: e.target.value })}
              />
            </div>
            <div className="field">
              <label>URL de verificación / carpeta</label>
              <input
                className="input"
                value={credForm.url}
                onChange={(e) => setCredForm({ ...credForm, url: e.target.value })}
              />
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', marginBottom: '1rem' }}>
              <input
                type="checkbox"
                checked={credForm.visible}
                onChange={(e) => setCredForm({ ...credForm, visible: e.target.checked })}
              />
              Visible en landing pública
            </label>
            <div style={{ display: 'flex', gap: '0.6rem' }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {credForm.id ? 'Actualizar certificación' : 'Agregar certificación'}
              </button>
              {credForm.id && (
                <button type="button" className="btn" onClick={() => setCredForm(emptyCredential())}>
                  Cancelar edición
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
