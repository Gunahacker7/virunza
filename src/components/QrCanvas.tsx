import { useEffect, useRef } from 'react';
import QRCode from 'qrcode';

interface QrCanvasProps {
  value: string;
  size?: number;
  className?: string;
}

export function QrCanvas({ value, size = 200, className = '' }: QrCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !value) return;
    QRCode.toCanvas(
      canvas,
      value,
      {
        width: size,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#1A1A1A',
          light: '#FFFFFF',
        },
      },
      (err) => {
        if (err) console.error('QR generation failed:', err);
      }
    );
  }, [value, size]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className={`rounded-xl bg-white p-1.5 shadow-sm ring-1 ring-black/5 ${className}`}
      aria-label="QR Code"
    />
  );
}
