export default function Loading() {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="skeleton h-2.5 w-24 rounded-full" />
        <div className="skeleton h-8 w-56 rounded-xl" />
        <div className="skeleton h-3 w-full max-w-md rounded-full" />
      </div>
      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="card p-4">
            <div className="skeleton h-2.5 w-20 rounded-full" />
            <div className="skeleton mt-3 h-7 w-24 rounded-lg" />
            <div className="skeleton mt-2 h-2.5 w-28 rounded-full" />
          </div>
        ))}
      </div>
      <div className="grid gap-3.5 xl:grid-cols-12">
        <div className="card h-[340px] p-5 xl:col-span-8">
          <div className="skeleton h-3 w-28 rounded-full" />
          <div className="skeleton mt-3 h-7 w-40 rounded-lg" />
          <div className="skeleton mt-6 h-[220px] w-full rounded-2xl" />
        </div>
        <div className="card h-[340px] p-5 xl:col-span-4">
          <div className="skeleton h-3 w-24 rounded-full" />
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="skeleton mt-4 h-9 w-full rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
