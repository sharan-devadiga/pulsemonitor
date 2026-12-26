import { useState } from "react";
import { useForm } from "react-hook-form";
import { useDispatch, useSelector } from "react-redux";
import { Mail, UserPlus } from "lucide-react";
import { organizationApi } from "../../api/endpoints.js";
import { selectCurrentOrganization } from "../../app/organizationSlice.js";
import { pushToast } from "../../app/toastSlice.js";
import { PageHeader, Panel } from "../../components/layout.jsx";
import { tableClasses } from "../../utils/tableClasses.js";
import { EmptyState, ErrorState, Notice, PageLoader } from "../../components/feedback.jsx";
import { Modal } from "../../components/Modal.jsx";
import { Button } from "../../components/Button.jsx";
import { SelectField, TextField } from "../../components/Field.jsx";
import { useRequest } from "../../utils/useRequest.js";
import { useAction } from "../../utils/useAction.js";
import { applyServerErrors, errorMessage } from "../../utils/errors.js";
import { INVITE_ROLE_OPTIONS, can } from "../../utils/roles.js";
import { formatDateTime } from "../../utils/format.js";

const statusStyle = {
  pending: "bg-warn-bg text-warn",
  accepted: "bg-up-bg text-up",
  revoked: "bg-idle-bg text-idle",
  expired: "bg-idle-bg text-idle",
};

function InviteDialog({ open, onClose, onInvited }) {
  const dispatch = useDispatch();
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { email: "", role: "member" } });

  const close = () => {
    reset();
    setFormError("");
    onClose();
  };

  const onSubmit = async (values) => {
    setFormError("");
    try {
      await organizationApi.invite({ email: values.email.trim().toLowerCase(), role: values.role });
      dispatch(pushToast(`Invitation sent to ${values.email.trim()}`));
      close();
      onInvited();
    } catch (error) {
      if (!applyServerErrors(error, setError)) setFormError(errorMessage(error));
    }
  };

  return (
    <Modal
      open={open}
      title="Invite a member"
      onClose={close}
      footer={
        <>
          <Button onClick={close} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit(onSubmit)} loading={isSubmitting}>
            Send invitation
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
        {formError ? <Notice tone="error">{formError}</Notice> : null}
        <TextField
          label="Email"
          type="email"
          data-autofocus
          error={errors.email?.message}
          {...register("email", {
            required: "Email is required",
            pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "Enter a valid email address" },
          })}
        />
        <SelectField
          label="Role"
          hint="Admins manage members and settings, members edit monitors, viewers are read only."
          options={INVITE_ROLE_OPTIONS.map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }))}
          {...register("role")}
        />
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
}

export function InvitationsPage() {
  const organization = useSelector(selectCurrentOrganization);
  const { data, error, loading, reload } = useRequest(() => organizationApi.invitations());
  const { pending, run } = useAction();
  const [inviting, setInviting] = useState(false);

  if (!can.manageMembers(organization.role)) {
    return (
      <>
        <PageHeader title="Invitations" />
        <Notice tone="warn">Only owners and admins can manage invitations.</Notice>
      </>
    );
  }

  const revoke = async (invitation) => {
    const result = await run(() => organizationApi.revokeInvitation(invitation.id), "Invitation revoked");
    if (result.ok) reload();
  };

  return (
    <>
      <PageHeader
        title="Invitations"
        description="Invite teammates by email. Links expire after 7 days."
        actions={
          <Button variant="primary" onClick={() => setInviting(true)} disabled={organization.isPersonal}>
            <UserPlus className="size-4" aria-hidden="true" />
            Invite member
          </Button>
        }
      />

      {organization.isPersonal ? <div className="mb-4"><Notice>A personal organization cannot have other members. Create a new organization to work with a team.</Notice></div> : null}

      <Panel flush>
        {loading && !data ? <PageLoader /> : null}
        {error ? <ErrorState error={error} onRetry={reload} /> : null}
        {data && data.invitations.length === 0 ? (
          <EmptyState icon={Mail} title="No invitations" description="Invitations you send will be listed here with their status." />
        ) : null}
        {data && data.invitations.length > 0 ? (
          <div className={tableClasses.wrap}>
            <table className={tableClasses.table}>
              <thead className={tableClasses.head}>
                <tr>
                  <th className={tableClasses.th}>Email</th>
                  <th className={tableClasses.th}>Role</th>
                  <th className={tableClasses.th}>Status</th>
                  <th className={tableClasses.th}>Expires</th>
                  <th className={`${tableClasses.th} text-right`}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.invitations.map((invitation) => (
                  <tr key={invitation.id} className={tableClasses.row}>
                    <td className={tableClasses.td}>{invitation.email}</td>
                    <td className={`${tableClasses.td} capitalize`}>{invitation.role}</td>
                    <td className={tableClasses.td}>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${statusStyle[invitation.status]}`}>{invitation.status}</span>
                    </td>
                    <td className={`${tableClasses.td} text-muted`}>{formatDateTime(invitation.expiresAt)}</td>
                    <td className={`${tableClasses.td} text-right`}>
                      {invitation.status === "pending" ? (
                        <Button size="sm" onClick={() => revoke(invitation)} disabled={pending}>
                          Revoke
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Panel>

      <InviteDialog open={inviting} onClose={() => setInviting(false)} onInvited={reload} />
    </>
  );
}
