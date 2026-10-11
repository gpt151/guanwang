"use client";

import { useEffect, useRef } from "react";

type Particle = {
  x: number;
  y: number;
  size: number;
  alpha: number;
  vx: number;
  vy: number;
};

export function ParticleTrail() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");

    if (!canvas || !context) {
      return;
    }

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const isMobileUserAgent = /Android|iPhone|iPad|iPod/i.test(
      navigator.userAgent,
    );

    if (prefersReducedMotion || isMobileUserAgent) {
      return;
    }

    const particles: Particle[] = [];
    let animationFrame = 0;

    const syncCanvasSize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };

    const handleMouseMove = (event: MouseEvent) => {
      if (particles.length > 120) {
        particles.shift();
      }

      particles.push({
        x: event.clientX,
        y: event.clientY,
        size: Math.random() * 2 + 1,
        alpha: 0.8,
        vx: (Math.random() - 0.5) * 0.6,
        vy: (Math.random() - 0.5) * 0.6,
      });
    };

    const renderParticles = () => {
      context.clearRect(0, 0, canvas.width, canvas.height);

      const isDark = document.documentElement.classList.contains("dark");

      for (let index = particles.length - 1; index >= 0; index -= 1) {
        const particle = particles[index];

        context.fillStyle = isDark
          ? `rgba(250, 249, 245, ${particle.alpha * 0.2})`
          : `rgba(20, 20, 19, ${particle.alpha * 0.2})`;
        context.beginPath();
        context.arc(
          particle.x,
          particle.y,
          particle.size,
          0,
          Math.PI * 2,
        );
        context.fill();

        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.alpha -= 0.015;

        if (particle.alpha <= 0) {
          particles.splice(index, 1);
        }
      }

      animationFrame = window.requestAnimationFrame(renderParticles);
    };

    syncCanvasSize();
    window.addEventListener("resize", syncCanvasSize);
    window.addEventListener("mousemove", handleMouseMove);
    animationFrame = window.requestAnimationFrame(renderParticles);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener("resize", syncCanvasSize);
      window.removeEventListener("mousemove", handleMouseMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
