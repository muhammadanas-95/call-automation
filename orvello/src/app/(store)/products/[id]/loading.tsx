export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl animate-pulse px-4 py-8 sm:px-6">
      <div className="h-4 w-56 rounded bg-black/5" />
      <div className="mt-6 grid gap-10 lg:grid-cols-2 lg:gap-16">
        <div className="aspect-square rounded-[2rem] bg-black/5" />
        <div className="space-y-4 lg:py-4">
          <div className="h-3 w-24 rounded bg-black/5" />
          <div className="h-12 w-3/4 rounded-xl bg-black/5" />
          <div className="h-8 w-40 rounded-lg bg-black/5" />
          <div className="h-24 rounded-xl bg-black/5" />
          <div className="h-14 rounded-full bg-black/5" />
        </div>
      </div>
    </div>
  );
}
