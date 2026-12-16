export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse px-6 py-8">
      <div className="h-7 w-32 rounded bg-slate-200" />
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-20 rounded-xl bg-slate-200" />
        ))}
      </div>
      <div className="mt-8 h-64 rounded-xl bg-slate-200" />
    </div>
  );
}
