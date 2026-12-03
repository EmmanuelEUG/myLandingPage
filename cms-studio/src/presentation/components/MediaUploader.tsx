import { useRef, useState, type ChangeEvent } from 'react';
import type { CmsGatewayPort } from '../../application/ports.ts';
import {
  resolveStudioMediaUrl,
  validateImageFileCandidate,
} from '../../domain/validators.ts';

export interface MediaUploaderProps {
  gateway: CmsGatewayPort;
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  placeholder?: string;
}

export function MediaUploader({
  gateway,
  label,
  value,
  onChange,
  placeholder = '/media/... o https://...',
}: MediaUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewUrl = resolveStudioMediaUrl(value, gateway.apiBase);

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    const check = validateImageFileCandidate({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (!check.ok) {
      setError(check.error);
      return;
    }

    setUploading(true);
    try {
      const asset = await gateway.uploadMedia(file);
      onChange(asset.public_url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al subir la imagen.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="field">
      <label>{label}</label>
      <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          type="text"
          className="input"
          style={{ flex: '1 1 220px' }}
          placeholder={placeholder}
          value={value}
          onChange={(e) => {
            setError(null);
            onChange(e.target.value);
          }}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          style={{ display: 'none' }}
          onChange={(e) => void handleFileSelect(e)}
        />
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
        >
          {uploading ? 'Subiendo...' : 'Subir imagen ↑'}
        </button>
        {value && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setError(null);
              onChange('');
            }}
          >
            Limpiar
          </button>
        )}
      </div>

      {error && (
        <div className="alert alert-error" style={{ marginTop: '0.5rem', marginBottom: 0 }}>
          {error}
        </div>
      )}

      {previewUrl && (
        <div
          style={{
            marginTop: '0.5rem',
            padding: '0.5rem',
            borderRadius: '10px',
            border: '1px solid var(--border)',
            background: 'rgba(8, 7, 17, 0.7)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.75rem',
            maxWidth: '100%',
            overflow: 'hidden',
          }}
        >
          <img
            src={previewUrl}
            alt="Vista previa subida"
            style={{
              maxHeight: '72px',
              maxWidth: '140px',
              objectFit: 'contain',
              borderRadius: '6px',
              flexShrink: 0,
            }}
          />
          <span
            className="muted"
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.72rem',
              wordBreak: 'break-all',
              minWidth: 0,
              flex: '1 1 160px',
            }}
          >
            {value}
          </span>
        </div>
      )}
    </div>
  );
}
