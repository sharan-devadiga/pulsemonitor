import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useDispatch } from "react-redux";
import { notificationApi } from "../../api/endpoints.js";
import { pushToast } from "../../app/toastSlice.js";
import { PageHeader, Panel } from "../../components/layout.jsx";
import { ErrorState, Notice, PageLoader } from "../../components/feedback.jsx";
import { Button } from "../../components/Button.jsx";
import { CheckboxField } from "../../components/Field.jsx";
import { useRequest } from "../../utils/useRequest.js";
import { errorMessage } from "../../utils/errors.js";

function PreferencesForm({ preferences, onSaved }) {
  const dispatch = useDispatch();
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { isSubmitting, isDirty },
  } = useForm({ defaultValues: preferences });
  const enabled = useWatch({ control, name: "emailEnabled" });

  const onSubmit = async (values) => {
    setFormError("");
    try {
      const saved = await notificationApi.updatePreferences(values);
      dispatch(pushToast("Preferences saved"));
      reset(saved.preferences);
      onSaved();
    } catch (error) {
      setFormError(errorMessage(error));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6">
      {formError ? <Notice tone="error">{formError}</Notice> : null}
      <Panel title="Email" description="These settings apply only to you in this organization.">
        <div className="flex flex-col gap-5">
          <CheckboxField label="Send me email alerts" description="Turn this off to stop every alert email for this organization." {...register("emailEnabled")} />
          <fieldset disabled={!enabled} className="flex flex-col gap-5 border-t border-line pt-5 disabled:opacity-50">
            <legend className="sr-only">Alert types</legend>
            <CheckboxField label="Monitor goes down" description="When a monitor fails enough checks in a row." {...register("onDown")} />
            <CheckboxField label="Monitor recovers" description="When a monitor passes enough checks in a row after an outage." {...register("onRecovery")} />
            <CheckboxField label="Incident opened" description="Also alert when an incident is created for a monitor." {...register("onIncidentCreated")} />
            <CheckboxField label="Incident resolved" description="When someone resolves an incident or it closes on its own." {...register("onIncidentResolved")} />
          </fieldset>
        </div>
      </Panel>
      <div>
        <Button type="submit" variant="primary" loading={isSubmitting} disabled={!isDirty}>
          Save preferences
        </Button>
      </div>
    </form>
  );
}

export function NotificationPreferencesPage() {
  const { data, error, loading, reload } = useRequest(() => notificationApi.preferences());

  return (
    <>
      <PageHeader title="Notification preferences" description="Choose which alerts reach your inbox." />
      {loading && !data ? <PageLoader /> : null}
      {error ? <ErrorState error={error} onRetry={reload} /> : null}
      {data ? <PreferencesForm key={JSON.stringify(data.preferences)} preferences={data.preferences} onSaved={reload} /> : null}
    </>
  );
}
