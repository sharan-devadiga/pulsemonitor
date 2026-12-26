import { Loader2 } from "lucide-react";

const variants = {
  primary: "bg-accent text-accent-ink hover:opacity-90 border border-transparent",
  secondary: "bg-surface text-ink border border-line hover:bg-sunken",
  danger: "bg-down text-surface border border-transparent hover:opacity-90",
  ghost: "bg-transparent text-muted border border-transparent hover:bg-sunken hover:text-ink",
};

const sizes = {
  md: "h-9 px-3.5 text-sm",
  sm: "h-8 px-2.5 text-sm",
  icon: "h-8 w-8",
};

export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  disabled = false,
  className = "",
  children,
  type = "button",
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-control font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}
