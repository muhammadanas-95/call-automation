export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl animate-pulse px-6 py-8">
      <div className="h-4 w-16 rounded bg-slate-200" />
      <div className="mt-3 h-8 w-48 rounded bg-slate-200" />
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="h-72 rounded-xl bg-slate-200" />
        <div className="h-72 rounded-xl bg-slate-200" />
      </div>
    </div>
  );
}
