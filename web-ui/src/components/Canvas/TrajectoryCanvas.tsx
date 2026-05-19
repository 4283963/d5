import React, { useRef, useEffect, useCallback } from 'react';

interface TrajectoryData {
  positions: number[][][];
  active: boolean[][];
}

interface TrajectoryCanvasProps {
  width: number;
  height: number;
  data: TrajectoryData;
  currentFrame: number;
  showTrails?: boolean;
  trailLength?: number;
  cellRadius?: number;
}

export const TrajectoryCanvas: React.FC<TrajectoryCanvasProps> = ({
  width,
  height,
  data,
  currentFrame,
  showTrails = true,
  trailLength = 30,
  cellRadius = 4,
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

    ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
    ctx.fillRect(0, 0, width, height);

    const nCells = data.positions[0]?.length || 0;
    if (nCells === 0 || currentFrame >= data.positions.length) return;

    const startFrame = showTrails ? Math.max(0, currentFrame - trailLength) : currentFrame;

    for (let cellIdx = 0; cellIdx < nCells; cellIdx++) {
      if (!data.active[currentFrame][cellIdx]) continue;

      const positions: [number, number][] = [];
      for (let f = startFrame; f <= currentFrame; f++) {
        if (data.active[f] && data.active[f][cellIdx]) {
          positions.push([data.positions[f][cellIdx][0], data.positions[f][cellIdx][1]]);
        }
      }

      if (positions.length < 1) continue;

      if (showTrails && positions.length > 1) {
        for (let p = 1; p < positions.length; p++) {
          const alpha = p / positions.length;
          const hue = (cellIdx * 37) % 360;
          ctx.strokeStyle = `hsla(${hue}, 80%, 60%, ${alpha * 0.8})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(positions[p - 1][0] * width, positions[p - 1][1] * height);
          ctx.lineTo(positions[p][0] * width, positions[p][1] * height);
          ctx.stroke();
        }
      }

      const [lastX, lastY] = positions[positions.length - 1];
      const px = lastX * width;
      const py = lastY * height;

      const hue = (cellIdx * 37) % 360;
      const gradient = ctx.createRadialGradient(px, py, 0, px, py, cellRadius * 2);
      gradient.addColorStop(0, `hsla(${hue}, 90%, 70%, 1)`);
      gradient.addColorStop(0.5, `hsla(${hue}, 80%, 60%, 0.6)`);
      gradient.addColorStop(1, `hsla(${hue}, 70%, 50%, 0)`);

      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(px, py, cellRadius * 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `hsl(${hue}, 90%, 80%)`;
      ctx.beginPath();
      ctx.arc(px, py, cellRadius, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [data, currentFrame, width, height, showTrails, trailLength, cellRadius]);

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
