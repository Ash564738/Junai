export default function Loading() {
  return <div aria-label="Đang tải Junai" className="mx-auto max-w-7xl animate-pulse space-y-6">
    <div className="h-9 w-56 rounded-lg bg-paper" />
    <div className="h-20 rounded-2xl bg-paper" />
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">{Array.from({ length: 10 }, (_, index) => <div key={index} className="space-y-3 rounded-2xl border border-line bg-surface p-3"><div className="aspect-[2/3] rounded-xl bg-paper" /><div className="h-4 w-3/4 rounded bg-paper" /><div className="h-3 w-1/2 rounded bg-paper" /></div>)}</div>
  </div>;
}
