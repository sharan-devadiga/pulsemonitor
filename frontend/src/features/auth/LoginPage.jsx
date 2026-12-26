import { useState } from "react";
import { useForm } from "react-hook-form";
import { useLocation, useNavigate } from "react-router";
import { useDispatch } from "react-redux";
import { authApi } from "../../api/endpoints.js";
import { sessionStarted } from "../../app/authSlice.js";
import { TextField } from "../../components/Field.jsx";
import { Button } from "../../components/Button.jsx";
import { applyServerErrors, errorMessage } from "../../utils/errors.js";
import { AltLink, AuthHeading, FormError } from "./AuthForms.jsx";
import { emailRules } from "./rules.js";

export function LoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { email: "", password: "" } });

  const onSubmit = async (values) => {
    setFormError("");
    try {
      const data = await authApi.login({ email: values.email.trim().toLowerCase(), password: values.password });
      dispatch(sessionStarted(data));
      navigate(location.state?.from || "/", { replace: true });
    } catch (error) {
      if (!applyServerErrors(error, setError)) setFormError(errorMessage(error));
    }
  };

  return (
    <>
      <AuthHeading title="Sign in" description="Welcome back. Enter your details to open your dashboard." />
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <FormError message={formError} />
        <TextField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register("email", emailRules)} />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register("password", { required: "Password is required" })}
        />
        <Button type="submit" variant="primary" loading={isSubmitting}>
          Sign in
        </Button>
      </form>
      <div className="mt-6 flex flex-col gap-2 text-sm text-muted">
        <p>
          <AltLink to="/forgot-password">Forgot your password?</AltLink>
        </p>
        <p>
          New to PulseMonitor? <AltLink to="/register">Create an account</AltLink>
        </p>
      </div>
    </>
  );
}
