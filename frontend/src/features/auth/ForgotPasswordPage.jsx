import { useState } from "react";
import { useForm } from "react-hook-form";
import { authApi } from "../../api/endpoints.js";
import { TextField } from "../../components/Field.jsx";
import { Button } from "../../components/Button.jsx";
import { Notice } from "../../components/feedback.jsx";
import { applyServerErrors, errorMessage } from "../../utils/errors.js";
import { AltLink, AuthHeading, FormError } from "./AuthForms.jsx";
import { emailRules } from "./rules.js";

export function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState("");
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { email: "" } });

  const onSubmit = async (values) => {
    setFormError("");
    const email = values.email.trim().toLowerCase();
    try {
      await authApi.forgotPassword({ email });
      setSentTo(email);
    } catch (error) {
      if (!applyServerErrors(error, setError)) setFormError(errorMessage(error));
    }
  };

  return (
    <>
      <AuthHeading title="Reset your password" description="Enter your email and we will send a link that is valid for 30 minutes." />
      {sentTo ? (
        <Notice tone="success">If an account exists for {sentTo}, a reset link is on its way.</Notice>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
          <FormError message={formError} />
          <TextField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register("email", emailRules)} />
          <Button type="submit" variant="primary" loading={isSubmitting}>
            Send reset link
          </Button>
        </form>
      )}
      <p className="mt-6 text-sm text-muted">
        <AltLink to="/login">Back to sign in</AltLink>
      </p>
    </>
  );
}
