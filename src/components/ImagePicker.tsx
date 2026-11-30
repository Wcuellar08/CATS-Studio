import { useRef, useState } from 'react';
import { fileToCompressedDataUrl } from '../utils/image';
import { Icon } from './Icon';

interface Props {
  value: string;
  onChange: (dataUrl: string) => void;
  label?: string;
  required?: boolean;
  invalid?: boolean;
}

export function ImagePicker({ value, onChange, label = 'Imagen', required, invalid }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const onFile = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      onChange(await fileToCompressedDataUrl(f));
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  };

  return (
    <div className="field">
      <span className="label">
        {label} {required && <b className="req">*</b>}
      </span>
      <button
        type="button"
        className={`image-picker ${invalid ? 'is-invalid' : ''}`}
        onClick={() => ref.current?.click()}
      >
        {value ? (
          <img src={value} alt="Vista previa" />
        ) : (
          <span className="image-picker-empty">
            <Icon name="camera" size={30} />
            {busy ? 'Procesando…' : 'Tomar foto o elegir imagen'}
          </span>
        )}
      </button>
      {value && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => ref.current?.click()}>
          Cambiar imagen
        </button>
      )}
      <input
        ref={ref}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => onFile(e.target.files?.[0])}
      />
    </div>
  );
}
