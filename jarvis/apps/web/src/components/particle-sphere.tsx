import { useEffect, useRef } from "react";

const COUNT = 140;
const SIZE = 224;

const points = Array.from({ length: COUNT }, (_, index) => {
  const y = 1 - (index / (COUNT - 1)) * 2;
  const radius = Math.sqrt(1 - y * y);
  const theta = Math.PI * (3 - Math.sqrt(5)) * index;
  return {
    x: Math.cos(theta) * radius,
    y,
    z: Math.sin(theta) * radius,
  };
});

export const ParticleSphere = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const ratio = window.devicePixelRatio || 1;
    canvas.width = SIZE * ratio;
    canvas.height = SIZE * ratio;
    context.scale(ratio, ratio);

    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let animation = 0;

    const draw = (time: number) => {
      context.clearRect(0, 0, SIZE, SIZE);
      const rotation = reduced ? 0.6 : time * 0.00035;
      const cosine = Math.cos(rotation);
      const sine = Math.sin(rotation);
      const center = SIZE / 2;
      const radius = SIZE * 0.38;

      for (const point of points) {
        const x = point.x * cosine - point.z * sine;
        const z = point.x * sine + point.z * cosine;
        const perspective = 1.7 / (1.7 - z * 0.55);
        const alpha = 0.2 + ((z + 1) / 2) * 0.8;
        context.beginPath();
        context.fillStyle = `rgba(125, 211, 252, ${alpha})`;
        context.arc(
          center + x * radius * perspective,
          center + point.y * radius * perspective,
          1.1 + perspective * 0.45,
          0,
          Math.PI * 2,
        );
        context.fill();
      }

      if (!reduced && typeof window.requestAnimationFrame === "function") {
        animation = window.requestAnimationFrame(draw);
      }
    };

    draw(0);
    return () => {
      if (animation) window.cancelAnimationFrame(animation);
    };
  }, []);

  return <canvas ref={canvasRef} className="h-56 w-56" aria-hidden="true" />;
};
