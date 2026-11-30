import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Modal } from './Modal';

interface Props {
  onScan: (text: string) => void;
  onClose: () => void;
  /** Mantener la cámara abierta para escanear varios artículos seguidos. */
  continuous?: boolean;
}

export function QrScanner({ onScan, onClose, continuous = true }: Props) {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;
  const [error, setError] = useState('');
  const [flash, setFlash] = useState('');

  useEffect(() => {
    const id = 'qr-reader';
    const scanner = new Html5Qrcode(id, {
      formatsToSupport: [
        Html5QrcodeSupportedFormats.QR_CODE,
        Html5QrcodeSupportedFormats.CODE_128,
        Html5QrcodeSupportedFormats.EAN_13,
      ],
      verbose: false,
    });
    scannerRef.current = scanner;
    let stopped = false;

    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: (w, h) => {
            const s = Math.floor(Math.min(w, h) * 0.7);
            return { width: s, height: s };
          } },
        (text) => {
          const t = Date.now();
          // Evita leer el mismo código varias veces seguidas
          if (text === lastRef.current.text && t - lastRef.current.at < 2000) return;
          lastRef.current = { text, at: t };
          if ('vibrate' in navigator) navigator.vibrate?.(80);
          setFlash('¡Leído!');
          setTimeout(() => setFlash(''), 700);
          onScanRef.current(text);
          if (!continuous) onClose();
        },
        () => {},
      )
      .catch((e: unknown) => {
        const msg = String((e as Error)?.message ?? e);
        if (!window.isSecureContext) {
          setError('La cámara solo funciona con conexión segura (https).');
        } else if (/permission|NotAllowed/i.test(msg)) {
          setError('No se dio permiso para usar la cámara. Actívalo en la configuración del navegador.');
        } else {
          setError('No se pudo abrir la cámara: ' + msg);
        }
      });

    return () => {
      if (stopped) return;
      stopped = true;
      if (scanner.isScanning) {
        scanner
          .stop()
          .then(() => scanner.clear())
          .catch(() => {});
      }
    };
  }, [continuous, onClose]);

  return (
    <Modal title="Escanear código QR" onClose={onClose}>
      {error ? (
        <p className="alert alert-error">{error}</p>
      ) : (
        <p className="muted small">Apunta la cámara al QR de la etiqueta del artículo.</p>
      )}
      <div className="scanner-wrap">
        <div id="qr-reader" />
        {flash && <div className="scanner-flash">{flash}</div>}
      </div>
      <button className="btn btn-block" onClick={onClose}>
        Terminar
      </button>
    </Modal>
  );
}
