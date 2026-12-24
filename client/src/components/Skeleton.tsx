export function SkeletonBlock({ className = "h-5 w-full" }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-navy-mist/80 ${className}`} aria-hidden="true" />;
}

export function ReportSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="جارٍ تحميل التقرير">
      <div className="rounded-panel bg-navy/90 p-8">
        <SkeletonBlock className="h-8 w-64 bg-white/15" />
        <SkeletonBlock className="mt-4 h-5 w-48 bg-white/15" />
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          <SkeletonBlock className="h-16 bg-white/10" />
          <SkeletonBlock className="h-16 bg-white/10" />
          <SkeletonBlock className="h-16 bg-white/10" />
        </div>
      </div>
      <div className="card p-6">
        <SkeletonBlock className="h-6 w-48" />
        <SkeletonBlock className="mt-3 h-4 w-full max-w-xl" />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card p-5">
            <SkeletonBlock className="h-6 w-36" />
            <SkeletonBlock className="mt-3 h-4 w-24" />
            <SkeletonBlock className="mt-5 h-5 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-5" role="status" aria-label="جارٍ تحميل البيانات">
      {Array.from({ length: rows }).map((_, i) => (
        <SkeletonBlock key={i} className="h-11 w-full" />
      ))}
    </div>
  );
}
