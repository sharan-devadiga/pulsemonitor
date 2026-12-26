import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useDispatch, useSelector } from "react-redux";
import { organizationApi } from "../../api/endpoints.js";
import { selectOrganization, setOrganizations } from "../../app/organizationSlice.js";
import { pushToast } from "../../app/toastSlice.js";
import { PageLoader, Notice } from "../../components/feedback.jsx";
import { errorMessage } from "../../utils/errors.js";
import { AuthHeading } from "./AuthForms.jsx";

export function AcceptInvitationPage() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const status = useSelector((state) => state.auth.status);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (status !== "authenticated" || !token || started.current) return;
    started.current = true;
    (async () => {
      try {
        const { organization } = await organizationApi.acceptInvitation(token);
        const { organizations } = await organizationApi.list();
        dispatch(setOrganizations(organizations));
        dispatch(selectOrganization(organization.id));
        dispatch(pushToast(`You joined ${organization.name}`));
        navigate("/", { replace: true });
      } catch (acceptError) {
        setError(errorMessage(acceptError));
      }
    })();
  }, [status, token, dispatch, navigate]);

  if (status === "loading") return <PageLoader label="Restoring your session" />;

  if (!token) {
    return (
      <>
        <AuthHeading title="Invitation link is incomplete" />
        <Notice tone="error">This link has no invitation token. Ask for a new invitation.</Notice>
      </>
    );
  }

  if (status !== "authenticated") {
    const next = `/accept-invitation?token=${encodeURIComponent(token)}`;
    return (
      <>
        <AuthHeading title="Join an organization" description="Sign in with the email address that received the invitation, or create an account with it." />
        <div className="flex flex-col gap-2 text-sm">
          <Link to="/login" state={{ from: next }} className="font-medium text-accent hover:underline">
            Sign in to accept
          </Link>
          <Link to="/register" className="font-medium text-accent hover:underline">
            Create an account first
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <AuthHeading title="Joining organization" />
      {error ? (
        <>
          <Notice tone="error">{error}</Notice>
          <p className="mt-4 text-sm">
            <Link to="/" className="font-medium text-accent hover:underline">
              Go to dashboard
            </Link>
          </p>
        </>
      ) : (
        <PageLoader label="Accepting invitation" />
      )}
    </>
  );
}
