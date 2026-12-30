import React, { useLayoutEffect, useRef, useState } from 'react';
import { ResponsiveContainer } from 'recharts';

interface SafeChartContainerProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  chartKey?: string;
}

export const SafeChartContainer: React.FC<SafeChartContainerProps> = ({
  children,
  className,
  style,
  chartKey,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.floor(rect.width);
      const height = Math.floor(rect.height);

      if (width > 0 && height > 0) {
        setSize((prev) =>
          prev && prev.width === width && prev.height === height
            ? prev
            : { width, height }
        );
      } else {
        setSize((prev) => (prev === null ? prev : null));
      }
    };

    updateSize();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateSize);
      return () => window.removeEventListener('resize', updateSize);
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const width = Math.floor(entry.contentRect.width);
      const height = Math.floor(entry.contentRect.height);

      if (width > 0 && height > 0) {
        setSize((prev) =>
          prev && prev.width === width && prev.height === height
            ? prev
            : { width, height }
        );
      } else {
        setSize((prev) => (prev === null ? prev : null));
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} className={className} style={style}>
      {size ? (
        <ResponsiveContainer
          key={chartKey}
          width="100%"
          height="100%"
          minWidth={0}
          minHeight={0}
          initialDimension={size}
        >
          {children}
        </ResponsiveContainer>
      ) : null}
    </div>
  );
};
