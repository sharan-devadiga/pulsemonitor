import { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router";
import { useDispatch } from "react-redux";
import { authApi } from "../../api/endpoints.js";
import { sessionEnded } from "../../app/authSlice.js";
import { pushToast } from "../../app/toastSlice.js";
import { PageHeader, Panel } from "../../components/layout.jsx";
import { Notice } from "../../components/feedback.jsx";
import { ConfirmDialog } from "../../components/ConfirmDialog.jsx";
import { Button } from "../../components/Button.jsx";
import { TextField } from "../../components/Field.jsx";
import { useAction } from "../../utils/useAction.js";
import { applyServerErrors, errorMessage } from "../../utils/errors.js";
import { passwordRules } from "../auth/rules.js";

function ChangePasswordForm() {
  const dispatch = useDispatch();
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    reset,
    setError,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" } });

  const onSubmit = async (values) => {
    setFormError("");
    try {
      await authApi.changePassword({ currentPassword: values.currentPassword, newPassword: values.newPassword });
      dispatch(pushToast("Password changed. Other devices were signed out."));
      reset();
    } catch (error) {
      if (!applyServerErrors(error, setError)) setFormError(errorMessage(error));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex max-w-md flex-col gap-4">
      {formError ? <Notice tone="error">{formError}</Notice> : null}
      <TextField
        label="Current password"
        type="password"
        autoComplete="current-password"
        error={errors.currentPassword?.message}
        {...register("currentPassword", { required: "Current password is required" })}
      />
      <TextField
        label="New password"
        type="password"
        autoComplete="new-password"
        error={errors.newPassword?.message}
        {...register("newPassword", passwordRules)}
      />
      <TextField
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        error={errors.confirmPassword?.message}
        {...register("confirmPassword", {
          required: "Confirm your new password",
          validate: (value) => value === getValues("newPassword") || "Passwords do not match",
        })}
      />
      <div>
        <Button type="submit" variant="primary" loading={isSubmitting}>
          Change password
        </Button>
      </div>
    </form>
  );
}

export function AccountSettingsPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { pending, run } = useAction();
  const [dialog, setDialog] = useState(null);
  const [password, setPassword] = useState("");

  const endSession = (message) => {
    dispatch(sessionEnded());
    dispatch(pushToast(message));
    navigate("/login", { replace: true });
  };

  const signOutEverywhere = async () => {
    const result = await run(() => authApi.logoutAll());
    if (result.ok) endSession("Signed out on every device");
  };

  const deactivate = async () => {
    const result = await run(() => authApi.deactivate({ password }));
    if (result.ok) endSession("Your account was deactivated");
  };

  const closeDialog = () => {
    setDialog(null);
    setPassword("");
  };

  return (
    <>
      <PageHeader title="Account settings" description="Password and sign in security." />
      <div className="flex flex-col gap-6">
        <Panel title="Change password" description="You stay signed in here. Every other device is signed out.">
          <ChangePasswordForm />
        </Panel>

        <Panel title="Sessions">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium">Sign out on all devices</p>
              <p className="text-sm text-muted">Ends every active session, including this one.</p>
            </div>
            <Button onClick={() => setDialog("sessions")}>Sign out everywhere</Button>
          </div>
        </Panel>

        <Panel title="Deactivate account">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium">Deactivate your account</p>
              <p className="max-w-lg text-sm text-muted">
                You are signed out and cannot sign in until you reactivate. Your personal organization and its data are deleted. Transfer ownership of shared organizations first.
              </p>
            </div>
            <Button variant="danger" onClick={() => setDialog("deactivate")}>
              Deactivate
            </Button>
          </div>
        </Panel>
      </div>

      <ConfirmDialog
        open={dialog === "sessions"}
        title="Sign out everywhere"
        description="You will be signed out on every device, including this one."
        confirmLabel="Sign out everywhere"
        tone="primary"
        loading={pending}
        onConfirm={signOutEverywhere}
        onClose={closeDialog}
      />

      <ConfirmDialog
        open={dialog === "deactivate"}
        title="Deactivate account"
        description="Enter your password to confirm. Your personal organization and its monitors will be deleted."
        confirmLabel="Deactivate account"
        loading={pending}
        confirmDisabled={password.length === 0}
        onConfirm={deactivate}
        onClose={closeDialog}
      >
        <TextField
          className="mt-4"
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          data-autofocus
        />
      </ConfirmDialog>
    </>
  );
}
