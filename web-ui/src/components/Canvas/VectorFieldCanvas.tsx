import React, { useRef, useEffect, useCallback } from 'react';

interface VectorFieldProps {
  width: number;
  height: number;
  u: number[][];
  v: number[][];
  scale?: number;
  arrowSpacing?: number;
}

export const VectorFieldCanvas: React.FC<VectorFieldProps> = ({
  width,
  height,
  u,
  v,
  scale = 1.0,
  arrowSpacing = 5,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, width, height);

    const nx = u.length;
    const ny = u[0]?.length || 0;
    if (nx === 0 || ny === 0) return;

    const cellW = width / nx;
    const cellH = height / ny;

    let maxVel = 0;
    for (let i = 0; i < nx; i += arrowSpacing) {
      for (let j = 0; j < ny; j += arrowSpacing) {
        const vel = Math.sqrt(u[i][j] ** 2 + v[i][j] ** 2);
        if (vel > maxVel) maxVel = vel;
      }
    }
    if (maxVel === 0) maxVel = 1e-10;

    for (let i = 0; i < nx; i += arrowSpacing) {
      for (let j = 0; j < ny; j += arrowSpacing) {
        const velMag = Math.sqrt(u[i][j] ** 2 + v[i][j] ** 2);
        if (velMag === 0) continue;

        const normalizedVel = Math.min(velMag / maxVel, 1);
        const arrowLen = normalizedVel * Math.min(cellW, cellH) * arrowSpacing * 0.8 * scale;

        const x = (i + 0.5) * cellW;
        const y = (j + 0.5) * cellH;
        const angle = Math.atan2(v[i][j], u[i][j]);

        const endX = x + Math.cos(angle) * arrowLen;
        const endY = y + Math.sin(angle) * arrowLen;

        const hue = 240 - normalizedVel * 240;
        const saturation = 80;
        const lightness = 50 + normalizedVel * 15;
        ctx.strokeStyle = `hsl(${hue}, ${saturation}%, ${lightness}%)`;
        ctx.fillStyle = `hsl(${hue}, ${saturation}%, ${lightness}%)`;
        ctx.lineWidth = 1;

        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        const headLen = Math.min(arrowLen * 0.3, 6);
        const headAngle = Math.PI / 6;
        ctx.beginPath();
        ctx.moveTo(endX, endY);
        ctx.lineTo(
          endX - headLen * Math.cos(angle - headAngle),
          endY - headLen * Math.sin(angle - headAngle)
        );
        ctx.lineTo(
          endX - headLen * Math.cos(angle + headAngle),
          endY - headLen * Math.sin(angle + headAngle)
        );
        ctx.closePath();
        ctx.fill();
      }
    }
  }, [u, v, width, height, scale, arrowSpacing]);

  useEffect(() => {
    draw();
  }, [draw]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width, height, display: 'block' }}
      className="rounded-lg"
    />
  );
};
