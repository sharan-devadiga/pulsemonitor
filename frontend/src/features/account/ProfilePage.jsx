import { useState } from "react";
import { useForm } from "react-hook-form";
import { useDispatch, useSelector } from "react-redux";
import { authApi } from "../../api/endpoints.js";
import { profileUpdated } from "../../app/authSlice.js";
import { pushToast } from "../../app/toastSlice.js";
import { PageHeader, Panel } from "../../components/layout.jsx";
import { Notice } from "../../components/feedback.jsx";
import { Button } from "../../components/Button.jsx";
import { TextField } from "../../components/Field.jsx";
import { applyServerErrors, errorMessage } from "../../utils/errors.js";

export function ProfilePage() {
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({ defaultValues: { name: user.name } });

  const onSubmit = async (values) => {
    setFormError("");
    try {
      const saved = await authApi.updateProfile({ name: values.name.trim() });
      dispatch(profileUpdated(saved.user));
      dispatch(pushToast("Profile updated"));
      reset({ name: saved.user.name });
    } catch (error) {
      if (!applyServerErrors(error, setError)) setFormError(errorMessage(error));
    }
  };

  return (
    <>
      <PageHeader title="Profile" description="How you appear to the people in your organizations." />
      <Panel className="max-w-xl">
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
          {formError ? <Notice tone="error">{formError}</Notice> : null}
          <TextField
            label="Name"
            autoComplete="name"
            error={errors.name?.message}
            {...register("name", {
              required: "Name is required",
              maxLength: { value: 100, message: "Use 100 characters or fewer" },
              validate: (value) => value.trim().length > 0 || "Name is required",
            })}
          />
          <TextField label="Email" value={user.email} readOnly disabled hint="Your email is your sign in and cannot be changed here." />
          <div>
            <Button type="submit" variant="primary" loading={isSubmitting} disabled={!isDirty}>
              Save changes
            </Button>
          </div>
        </form>
      </Panel>
    </>
  );
}
