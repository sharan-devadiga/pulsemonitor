import { Link } from "react-router";
import { Notice } from "../../components/feedback.jsx";

export function AuthHeading({ title, description }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {description ? <p className="mt-1.5 text-sm text-muted">{description}</p> : null}
    </div>
  );
}

export function FormError({ message }) {
  return message ? <Notice tone="error">{message}</Notice> : null;
}

export function AltLink({ to, children }) {
  return (
    <Link to={to} className="font-medium text-accent hover:underline">
      {children}
    </Link>
  );
}
