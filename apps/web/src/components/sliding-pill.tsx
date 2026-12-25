"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export type SlidingPillOption<T extends string = string> = {
  value: T;
  label: string;
  count?: number;
};

type PillMetrics = { left: number; width: number; ready: boolean };

export function SlidingPill<T extends string>({
  label,
  options,
  value,
  onChange,
  variant = "light",
}: {
  label: string;
  options: readonly SlidingPillOption<T>[];
  value: T;
  onChange: (next: T) => void;
  variant?: "light" | "dark";
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [metrics, setMetrics] = useState<PillMetrics>({ left: 0, width: 0, ready: false });

  const measure = useCallback(() => {
    const track = trackRef.current;
    const activeIndex = options.findIndex((opt) => opt.value === value);
    const activeButton = activeIndex >= 0 ? buttonRefs.current[activeIndex] : null;
    if (!track || !activeButton) {
      setMetrics((prev) => (prev.ready ? { left: 0, width: 0, ready: false } : prev));
      return;
    }
    const trackRect = track.getBoundingClientRect();
    const btnRect = activeButton.getBoundingClientRect();
    const left = btnRect.left - trackRect.left + track.scrollLeft;
    const width = btnRect.width;
    setMetrics((prev) =>
      prev.ready && Math.abs(prev.left - left) < 0.5 && Math.abs(prev.width - width) < 0.5
        ? prev
        : { left, width, ready: true },
    );
  }, [options, value]);

  useLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    buttonRefs.current.forEach((btn) => { if (btn) observer.observe(btn); });
    return () => observer.disconnect();
  }, [measure, options.length]);

  useEffect(() => {
    const activeIndex = options.findIndex((opt) => opt.value === value);
    const activeButton = activeIndex >= 0 ? buttonRefs.current[activeIndex] : null;
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    activeButton?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "nearest",
      inline: "nearest",
    });
  }, [options, value]);

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!options.length) return;
    const currentIndex = Math.max(0, options.findIndex((opt) => opt.value === value));
    let nextIndex = currentIndex;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % options.length;
    else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + options.length) % options.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = options.length - 1;
    else return;
    event.preventDefault();
    const nextOption = options[nextIndex];
    if (!nextOption) return;
    onChange(nextOption.value);
    buttonRefs.current[nextIndex]?.focus();
  };

  if (options.length < 2) return null;

  return (
    <div className="sliding-pill-wrap">
      <div
        ref={trackRef}
        className={`sliding-pill${variant === "dark" ? " is-dark" : ""}`}
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
      >
        <span
          aria-hidden="true"
          className={`sliding-pill-thumb${metrics.ready ? " is-ready" : ""}`}
          style={{
            width: `${metrics.width}px`,
            transform: `translate3d(${metrics.left}px, 0, 0)`,
          }}
        />
        {options.map((option, index) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              ref={(el) => { buttonRefs.current[index] = el; }}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              className={`sliding-pill-btn${active ? " is-active" : ""}`}
              onClick={() => onChange(option.value)}
            >
              <span>{option.label}</span>
              {typeof option.count === "number" && (
                <span className="sliding-pill-count">{option.count}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
