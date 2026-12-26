import { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router";
import { useDispatch } from "react-redux";
import { authApi } from "../../api/endpoints.js";
import { sessionStarted } from "../../app/authSlice.js";
import { pushToast } from "../../app/toastSlice.js";
import { TextField } from "../../components/Field.jsx";
import { Button } from "../../components/Button.jsx";
import { applyServerErrors, errorMessage } from "../../utils/errors.js";
import { AltLink, AuthHeading, FormError } from "./AuthForms.jsx";
import { emailRules, passwordRules } from "./rules.js";

export function RegisterPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    setError,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { name: "", email: "", password: "", confirm: "" } });

  const onSubmit = async (values) => {
    setFormError("");
    try {
      const data = await authApi.register({
        name: values.name.trim(),
        email: values.email.trim().toLowerCase(),
        password: values.password,
      });
      dispatch(
        sessionStarted({
          user: data.user,
          accessToken: data.accessToken,
          organizations: [data.organization],
          lastOrganizationId: data.organization.id,
        }),
      );
      dispatch(pushToast("Account created. Your personal organization is ready."));
      navigate("/", { replace: true });
    } catch (error) {
      if (!applyServerErrors(error, setError)) setFormError(errorMessage(error));
    }
  };

  return (
    <>
      <AuthHeading title="Create your account" description="You get a personal organization right away. Invite your team later." />
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <FormError message={formError} />
        <TextField
          label="Name"
          autoComplete="name"
          error={errors.name?.message}
          {...register("name", { required: "Name is required", maxLength: { value: 100, message: "Use at most 100 characters" } })}
        />
        <TextField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register("email", emailRules)} />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          error={errors.password?.message}
          hint="8 to 64 characters with upper and lower case letters, a digit and one of @.#$!%*?&"
          {...register("password", passwordRules)}
        />
        <TextField
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          error={errors.confirm?.message}
          {...register("confirm", {
            required: "Confirm your password",
            validate: (value) => value === getValues("password") || "Passwords do not match",
          })}
        />
        <Button type="submit" variant="primary" loading={isSubmitting}>
          Create account
        </Button>
      </form>
      <p className="mt-6 text-sm text-muted">
        Already have an account? <AltLink to="/login">Sign in</AltLink>
      </p>
    </>
  );
}
