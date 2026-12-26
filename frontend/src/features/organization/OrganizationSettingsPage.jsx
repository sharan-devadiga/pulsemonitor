import { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router";
import { useDispatch, useSelector } from "react-redux";
import { organizationApi } from "../../api/endpoints.js";
import { organizationRenamed, selectCurrentOrganization, setOrganizations } from "../../app/organizationSlice.js";
import { pushToast } from "../../app/toastSlice.js";
import { PageHeader, Panel } from "../../components/layout.jsx";
import { ErrorState, Notice, PageLoader } from "../../components/feedback.jsx";
import { ConfirmDialog } from "../../components/ConfirmDialog.jsx";
import { Button } from "../../components/Button.jsx";
import { TextField } from "../../components/Field.jsx";
import { useRequest } from "../../utils/useRequest.js";
import { useAction } from "../../utils/useAction.js";
import { applyServerErrors, errorMessage } from "../../utils/errors.js";
import { can } from "../../utils/roles.js";

const range = (label, min, max) => ({
  required: `${label} is required`,
  min: { value: min, message: `Minimum is ${min}` },
  max: { value: max, message: `Maximum is ${max}` },
  validate: (value) => Number.isInteger(Number(value)) || "Use a whole number",
});

function SettingsForm({ organization, canEdit, onSaved }) {
  const dispatch = useDispatch();
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    defaultValues: {
      name: organization.name,
      failureThreshold: organization.failureThreshold,
      recoveryThreshold: organization.recoveryThreshold,
      retentionDays: organization.retentionDays,
    },
  });

  const onSubmit = async (values) => {
    setFormError("");
    try {
      const { organization: saved } = await organizationApi.update({
        name: values.name.trim(),
        failureThreshold: Number(values.failureThreshold),
        recoveryThreshold: Number(values.recoveryThreshold),
        retentionDays: Number(values.retentionDays),
      });
      dispatch(organizationRenamed({ id: saved.id, name: saved.name }));
      dispatch(pushToast("Settings saved"));
      reset({
        name: saved.name,
        failureThreshold: saved.failureThreshold,
        recoveryThreshold: saved.recoveryThreshold,
        retentionDays: saved.retentionDays,
      });
      onSaved();
    } catch (error) {
      if (!applyServerErrors(error, setError)) setFormError(errorMessage(error));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      {formError ? <Notice tone="error">{formError}</Notice> : null}
      <TextField
        label="Organization name"
        disabled={!canEdit}
        error={errors.name?.message}
        {...register("name", { required: "Name is required", maxLength: { value: 100, message: "Use 100 characters or fewer" } })}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          label="Failures before an incident"
          type="number"
          hint="Consecutive failed checks"
          disabled={!canEdit}
          error={errors.failureThreshold?.message}
          {...register("failureThreshold", range("This value", 1, 10))}
        />
        <TextField
          label="Successes to recover"
          type="number"
          hint="Consecutive passed checks"
          disabled={!canEdit}
          error={errors.recoveryThreshold?.message}
          {...register("recoveryThreshold", range("This value", 1, 10))}
        />
        <TextField
          label="Keep results for (days)"
          type="number"
          hint="7 to 365"
          disabled={!canEdit}
          error={errors.retentionDays?.message}
          {...register("retentionDays", range("Retention", 7, 365))}
        />
      </div>
      {canEdit ? (
        <div>
          <Button type="submit" variant="primary" loading={isSubmitting} disabled={!isDirty}>
            Save changes
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted">Only owners and admins can change these settings.</p>
      )}
    </form>
  );
}

export function OrganizationSettingsPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const current = useSelector(selectCurrentOrganization);
  const { data, error, loading, reload } = useRequest(() => organizationApi.current());
  const { pending, run } = useAction();
  const [dialog, setDialog] = useState(null);
  const [confirmName, setConfirmName] = useState("");

  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const { organization } = data;
  const canEdit = can.editOrganization(current.role);

  const refreshOrganizations = async () => {
    const { organizations } = await organizationApi.list();
    dispatch(setOrganizations(organizations));
    navigate("/", { replace: true });
  };

  const leave = async () => {
    const result = await run(() => organizationApi.leave(), "You left the organization");
    if (result.ok) {
      setDialog(null);
      await refreshOrganizations();
    }
  };

  const destroy = async () => {
    const result = await run(() => organizationApi.remove({ confirmName }), "Organization deleted");
    if (result.ok) {
      setDialog(null);
      await refreshOrganizations();
    }
  };

  return (
    <>
      <PageHeader title="Organization settings" description={organization.isPersonal ? "Your personal workspace." : `${organization.memberCount} members`} />
      <div className="flex flex-col gap-6">
        <Panel title="General" description="Thresholds apply to every monitor in this organization.">
          <SettingsForm key={organization.updatedAt || organization.name} organization={organization} canEdit={canEdit} onSaved={reload} />
        </Panel>

        <Panel title="Leave or delete" description="These actions cannot be undone.">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium">Leave organization</p>
              <p className="text-sm text-muted">
                {organization.isPersonal ? "A personal organization cannot be left." : "You lose access to its monitors and incidents."}
              </p>
            </div>
            <Button onClick={() => setDialog("leave")} disabled={organization.isPersonal}>
              Leave
            </Button>
          </div>
          {can.deleteOrganization(current.role) ? (
            <div className="mt-4 flex flex-col gap-4 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium">Delete organization</p>
                <p className="text-sm text-muted">
                  {organization.isPersonal
                    ? "A personal organization is removed when you deactivate your account."
                    : "Removes every monitor, result, incident and member."}
                </p>
              </div>
              <Button variant="danger" onClick={() => setDialog("delete")} disabled={organization.isPersonal}>
                Delete
              </Button>
            </div>
          ) : null}
        </Panel>
      </div>

      <ConfirmDialog
        open={dialog === "leave"}
        title="Leave organization"
        description={`Leave ${organization.name}? You will need a new invitation to rejoin.`}
        confirmLabel="Leave organization"
        loading={pending}
        onConfirm={leave}
        onClose={() => setDialog(null)}
      />

      <ConfirmDialog
        open={dialog === "delete"}
        title="Delete organization"
        description={`This permanently deletes ${organization.name} and everything in it. Type the organization name to confirm.`}
        confirmLabel="Delete organization"
        loading={pending}
        confirmDisabled={confirmName !== organization.name}
        onConfirm={destroy}
        onClose={() => {
          setDialog(null);
          setConfirmName("");
        }}
      >
        <TextField className="mt-4" aria-label="Organization name" placeholder={organization.name} value={confirmName} onChange={(event) => setConfirmName(event.target.value)} data-autofocus />
      </ConfirmDialog>
    </>
  );
}
