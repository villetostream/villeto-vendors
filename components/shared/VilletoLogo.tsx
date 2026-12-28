import Image from "next/image";
import { cn } from "@/lib/utils";

interface VilletoLogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  showText?: boolean;
}

const SIZE_CONFIG = {
  sm: { width: 28, height: 22, iconClass: "h-[22px] w-7", textClass: "text-xl" },
  md: { width: 34, height: 27, iconClass: "h-[27px] w-[34px]", textClass: "text-2xl" },
  lg: { width: 44, height: 35, iconClass: "h-[35px] w-[44px]", textClass: "text-3xl" },
} as const;

export function VilletoLogo({
  className,
  size = "md",
  showText = true,
}: VilletoLogoProps) {
  const s = SIZE_CONFIG[size];

  return (
    <div className={cn("inline-flex items-center gap-2 select-none", className)}>
      <Image
        src="/images/Villeto.svg"
        alt={showText ? "" : "Villeto"}
        aria-hidden={showText ? true : undefined}
        width={s.width}
        height={s.height}
        className={cn(s.iconClass, "shrink-0 object-contain")}
        unoptimized
        priority
      />
      {showText && (
        <span
          className={cn(
            "font-bold tracking-tight text-foreground leading-none",
            s.textClass
          )}
        >
          Villeto
        </span>
      )}
    </div>
  );
}
