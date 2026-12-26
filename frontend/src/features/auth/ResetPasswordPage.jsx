import { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useSearchParams } from "react-router";
import { useDispatch } from "react-redux";
import { authApi } from "../../api/endpoints.js";
import { pushToast } from "../../app/toastSlice.js";
import { TextField } from "../../components/Field.jsx";
import { Button } from "../../components/Button.jsx";
import { Notice } from "../../components/feedback.jsx";
import { applyServerErrors, errorMessage } from "../../utils/errors.js";
import { AltLink, AuthHeading, FormError } from "./AuthForms.jsx";
import { passwordRules } from "./rules.js";

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    setError,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { password: "", confirm: "" } });

  if (!token) {
    return (
      <>
        <AuthHeading title="Reset link is incomplete" />
        <Notice tone="error">This link has no reset token. Request a new link and use the latest email.</Notice>
        <p className="mt-6 text-sm">
          <AltLink to="/forgot-password">Request a new link</AltLink>
        </p>
      </>
    );
  }

  const onSubmit = async (values) => {
    setFormError("");
    try {
      await authApi.resetPassword({ token, password: values.password });
      dispatch(pushToast("Password updated. Sign in with your new password."));
      navigate("/login", { replace: true });
    } catch (error) {
      if (!applyServerErrors(error, setError)) setFormError(errorMessage(error));
    }
  };

  return (
    <>
      <AuthHeading title="Choose a new password" description="You will be signed out everywhere after the change." />
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <FormError message={formError} />
        <TextField label="New password" type="password" autoComplete="new-password" error={errors.password?.message} {...register("password", passwordRules)} />
        <TextField
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          error={errors.confirm?.message}
          {...register("confirm", {
            required: "Confirm your password",
            validate: (value) => value === getValues("password") || "Passwords do not match",
          })}
        />
        <Button type="submit" variant="primary" loading={isSubmitting}>
          Update password
        </Button>
      </form>
    </>
  );
}
