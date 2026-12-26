import { useId } from "react";

const controlClass =
  "w-full rounded-control border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted/70 focus-visible:outline-offset-0 disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-down";

export function Field({ label, error, hint, children, className = "", labelFor }) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label ? (
        <label htmlFor={labelFor} className="text-sm font-medium text-ink">
          {label}
        </label>
      ) : null}
      {children}
      {hint && !error ? <p className="text-xs text-muted">{hint}</p> : null}
      {error ? (
        <p role="alert" className="text-xs text-down">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TextField({ label, error, hint, className = "", mono = false, ref, ...props }) {
  const id = useId();
  return (
    <Field label={label} error={error} hint={hint} className={className} labelFor={id}>
      <input
        id={id}
        ref={ref}
        aria-invalid={error ? "true" : undefined}
        className={`${controlClass} h-9 ${mono ? "font-mono text-[13px]" : ""}`}
        {...props}
      />
    </Field>
  );
}

export function SelectField({ label, error, hint, className = "", options, ref, ...props }) {
  const id = useId();
  return (
    <Field label={label} error={error} hint={hint} className={className} labelFor={id}>
      <select id={id} ref={ref} aria-invalid={error ? "true" : undefined} className={`${controlClass} h-9`} {...props}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function TextAreaField({ label, error, hint, className = "", mono = false, ref, ...props }) {
  const id = useId();
  return (
    <Field label={label} error={error} hint={hint} className={className} labelFor={id}>
      <textarea
        id={id}
        ref={ref}
        aria-invalid={error ? "true" : undefined}
        className={`${controlClass} min-h-24 py-2 ${mono ? "font-mono text-[13px]" : ""}`}
        {...props}
      />
    </Field>
  );
}

export function CheckboxField({ label, description, ref, ...props }) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3">
      <input id={id} ref={ref} type="checkbox" className="mt-1 size-4 accent-[var(--accent)]" {...props} />
      <span className="flex flex-col">
        <span className="text-sm font-medium text-ink">{label}</span>
        {description ? <span className="text-xs text-muted">{description}</span> : null}
      </span>
    </label>
  );
}

export const inputClass = `${controlClass} h-9`;
