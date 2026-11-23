"use client";

import { useRef, useState, useCallback, useEffect } from "react";
export default function TiltCard({
  children,
  className = "",
  style = {},
  maxTilt = 7,
  glare = true,
  onClick,
  onMouseEnter,
  as: Component = "div",
  ...props
}) {
  const cardRef = useRef(null);
  const rafId = useRef(null);
  const [transform, setTransform] = useState("");
  const [glarePos, setGlarePos] = useState({ x: 50, y: 50, opacity: 0 });
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    return () => {
      if (rafId.current) cancelAnimationFrame(rafId.current);
    };
  }, []);

  const handleMouseMove = useCallback(
    (e) => {
      if (!cardRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      if (rafId.current) cancelAnimationFrame(rafId.current);
      rafId.current = requestAnimationFrame(() => {
        const xPercent = (x / rect.width) * 100;
        const yPercent = (y / rect.height) * 100;

        const tiltX = ((y / rect.height) - 0.5) * -maxTilt;
        const tiltY = ((x / rect.width) - 0.5) * maxTilt;

        setTransform(
          `perspective(1100px) rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg) translateY(-8px) translateZ(18px) scale3d(1.025, 1.025, 1.025)`
        );
        if (glare) {
          setGlarePos({ x: xPercent, y: yPercent, opacity: 0.25 });
        }
      });
    },
    [maxTilt, glare]
  );

  const handleMouseEnterInternal = (e) => {
    setIsHovered(true);
    if (onMouseEnter) onMouseEnter(e);
  };

  const handleMouseLeave = () => {
    if (rafId.current) cancelAnimationFrame(rafId.current);
    setIsHovered(false);
    setTransform("");
    if (glare) {
      setGlarePos((prev) => ({ ...prev, opacity: 0 }));
    }
  };

  return (
    <Component
      ref={cardRef}
      className={`tilt-card-container ${isHovered ? "is-tilted" : ""} ${className}`}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnterInternal}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      style={{
        ...style,
        transform: transform || undefined,
        transition: isHovered
          ? "transform 0.08s ease-out, box-shadow 0.2s ease"
          : "transform 0.5s cubic-bezier(0.2, 1, 0.3, 1), box-shadow 0.4s ease",
        position: "relative",
      }}
      {...props}
    >
      {children}
      {glare && (
        <div
          className="tilt-card-glare"
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "inherit",
            pointerEvents: "none",
            background: `radial-gradient(circle at ${glarePos.x}% ${glarePos.y}%, rgba(255,255,255,${glarePos.opacity}), transparent 60%)`,
            transition: "opacity 0.25s ease",
            zIndex: 3,
          }}
          aria-hidden="true"
        />
      )}
    </Component>
  );
}
