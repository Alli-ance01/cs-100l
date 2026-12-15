export function SkeletonList({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="animate-pulse rounded-2xl border border-slate-200 bg-white p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="h-3 w-28 rounded-md bg-slate-200" />
            <div className="h-5 w-16 rounded-full bg-slate-100" />
          </div>
          <div className="mt-3 h-4 w-3/4 rounded-md bg-slate-200" />
          <div className="mt-2 h-3 w-1/2 rounded-md bg-slate-100" />
        </div>
      ))}
    </div>
  );
}
