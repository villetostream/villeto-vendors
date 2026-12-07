"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ScrollableTabItem<T extends string> {
  label: string;
  value: T;
}

interface ScrollableTabsProps<T extends string> {
  tabs: ScrollableTabItem<T>[];
  activeTab: T;
  onChange: (value: T) => void;
  className?: string;
  ariaLabel?: string;
}

export function ScrollableTabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  className,
  ariaLabel = "Filter tabs",
}: ScrollableTabsProps<T>) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollLeft, clientWidth, scrollWidth } = el;
    setCanScrollLeft(scrollLeft > 1);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 1);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    updateScrollState();

    el.addEventListener("scroll", updateScrollState, { passive: true });
    const resizeObserver = new ResizeObserver(updateScrollState);
    resizeObserver.observe(el);

    return () => {
      el.removeEventListener("scroll", updateScrollState);
      resizeObserver.disconnect();
    };
  }, [updateScrollState, tabs]);

  const scrollByDirection = (direction: "left" | "right") => {
    const el = scrollRef.current;
    if (!el) return;
    const amount = Math.max(180, Math.round(el.clientWidth * 0.6));
    el.scrollBy({
      left: direction === "left" ? -amount : amount,
      behavior: "smooth",
    });
  };

  return (
    <div className={cn("relative flex items-center min-w-0 flex-1", className)}>
      {canScrollLeft && (
        <div className="pointer-events-none absolute left-0 inset-y-0 z-10 flex items-center bg-gradient-to-r from-white via-white/95 to-transparent pr-5">
          <button
            type="button"
            onClick={() => scrollByDirection("left")}
            aria-label="Scroll tabs left"
            className="pointer-events-auto flex h-7 w-7 items-center justify-center rounded-full border border-border bg-white text-muted-foreground shadow-xs hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <div
        ref={scrollRef}
        role="tablist"
        aria-label={ariaLabel}
        className="flex items-center gap-1 overflow-x-auto scrollbar-none scroll-smooth w-full"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-current={isActive ? "true" : undefined}
              onClick={(e) => {
                onChange(tab.value);
                e.currentTarget.scrollIntoView({
                  behavior: "smooth",
                  block: "nearest",
                  inline: "nearest",
                });
              }}
              className={cn(
                "px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors scroll-mx-10 cursor-pointer",
                isActive
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {canScrollRight && (
        <div className="pointer-events-none absolute right-0 inset-y-0 z-10 flex items-center bg-gradient-to-l from-white via-white/95 to-transparent pl-5">
          <button
            type="button"
            onClick={() => scrollByDirection("right")}
            aria-label="Scroll tabs right"
            className="pointer-events-auto flex h-7 w-7 items-center justify-center rounded-full border border-border bg-white text-muted-foreground shadow-xs hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
