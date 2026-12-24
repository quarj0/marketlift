import { cn } from "@/lib/utils";

export function ResultsSkeleton({
  view,
  className,
}: {
  view: "grid" | "list";
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        view === "grid"
          ? "grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 sm:gap-4"
          : "grid gap-3",
        className,
      )}
    >
      {Array.from({ length: view === "grid" ? 8 : 5 }).map((_, index) => (
        <div
          key={index}
          className={cn(
            "overflow-hidden rounded-xl border bg-white",
            view === "list" && "sm:grid sm:grid-cols-[240px_1fr]",
          )}
        >
          <div className="aspect-4/3 animate-pulse bg-slate-100 sm:aspect-auto sm:min-h-40" />
          <div className="space-y-3 p-3 sm:p-4">
            <div className="h-5 w-1/3 animate-pulse rounded bg-slate-100" />
            <div className="h-4 animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-4/5 animate-pulse rounded bg-slate-100" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}
