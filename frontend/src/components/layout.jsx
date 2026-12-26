export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Panel({ title, description, actions, children, className = "", flush = false }) {
  return (
    <section className={`rounded-xl border border-line bg-surface ${className}`}>
      {title || actions ? (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
          <div>
            <h2 className="text-sm font-semibold">{title}</h2>
            {description ? <p className="text-xs text-muted">{description}</p> : null}
          </div>
          {actions}
        </header>
      ) : null}
      <div className={flush ? "" : "p-4 sm:p-5"}>{children}</div>
    </section>
  );
}

export function StatStrip({ items }) {
  return (
    <dl className="grid grid-cols-2 divide-line rounded-xl border border-line bg-surface sm:grid-cols-4 sm:divide-x [&>div:nth-child(n+3)]:border-t [&>div:nth-child(n+3)]:border-line sm:[&>div:nth-child(n+3)]:border-t-0 [&>div:nth-child(even)]:border-l [&>div:nth-child(even)]:border-line sm:[&>div:nth-child(even)]:border-l-0">
      {items.map((item) => (
        <div key={item.label} className="px-4 py-3.5 sm:px-5">
          <dt className="text-xs text-muted">{item.label}</dt>
          <dd className={`mt-1 text-xl font-semibold ${item.tone || ""}`}>{item.value}</dd>
          {item.note ? <p className="mt-0.5 text-xs text-muted">{item.note}</p> : null}
        </div>
      ))}
    </dl>
  );
}
