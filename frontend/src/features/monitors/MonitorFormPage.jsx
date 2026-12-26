import { useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router";
import { useSelector } from "react-redux";
import { Plus, Trash2 } from "lucide-react";
import { monitorApi } from "../../api/endpoints.js";
import { selectCurrentOrganization } from "../../app/organizationSlice.js";
import { PageHeader, Panel } from "../../components/layout.jsx";
import { ErrorState, Notice, PageLoader } from "../../components/feedback.jsx";
import { Button } from "../../components/Button.jsx";
import { CheckboxField, SelectField, TextAreaField, TextField } from "../../components/Field.jsx";
import { useRequest } from "../../utils/useRequest.js";
import { useAction } from "../../utils/useAction.js";
import { applyServerErrors, errorMessage } from "../../utils/errors.js";
import { can } from "../../utils/roles.js";
import { INTERVALS, METHODS, METHODS_WITH_BODY, errorLabel } from "../../utils/monitorOptions.js";
import { formatMs } from "../../utils/format.js";

const defaults = {
  name: "",
  url: "",
  method: "GET",
  intervalSeconds: 300,
  timeoutMs: 10000,
  expectedStatusCodes: "200",
  expectedContent: "",
  requestBody: "",
  replaceHeaders: true,
  headers: [],
};

const parseCodes = (text) =>
  String(text)
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);

const codesRule = (text) => {
  const codes = parseCodes(text);
  if (codes.length === 0) return "Enter at least one status code";
  if (codes.length > 10) return "Use at most 10 status codes";
  if (codes.some((code) => !Number.isInteger(code) || code < 100 || code > 599)) return "Status codes must be between 100 and 599";
  return true;
};

const toValues = (monitor) => ({
  name: monitor.name,
  url: monitor.url,
  method: monitor.method,
  intervalSeconds: monitor.intervalSeconds,
  timeoutMs: monitor.timeoutMs,
  expectedStatusCodes: monitor.expectedStatusCodes.join(", "),
  expectedContent: monitor.expectedContent || "",
  requestBody: monitor.requestBody || "",
  replaceHeaders: monitor.headers.length === 0,
  headers: [],
});

const buildPayload = (values, { includeHeaders }) => {
  const sendsBody = METHODS_WITH_BODY.includes(values.method);
  const payload = {
    url: values.url.trim(),
    method: values.method,
    timeoutMs: Number(values.timeoutMs),
    expectedStatusCodes: parseCodes(values.expectedStatusCodes),
    expectedContent: values.method !== "HEAD" && values.expectedContent.trim() ? values.expectedContent.trim() : null,
    requestBody: sendsBody && values.requestBody.trim() ? values.requestBody : null,
  };
  if (includeHeaders) {
    payload.headers = values.headers.filter((header) => header.name.trim()).map((header) => ({ name: header.name.trim(), value: header.value }));
  }
  return payload;
};

function MonitorForm({ monitor }) {
  const navigate = useNavigate();
  const { pending, run } = useAction();
  const [formError, setFormError] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const editing = Boolean(monitor);

  const {
    register,
    control,
    handleSubmit,
    getValues,
    trigger,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: monitor ? toValues(monitor) : defaults });
  const { fields, append, remove } = useFieldArray({ control, name: "headers" });

  const method = useWatch({ control, name: "method" });
  const replaceHeaders = useWatch({ control, name: "replaceHeaders" });
  const showHeaderEditor = !editing || replaceHeaders;

  const onSubmit = async (values) => {
    setFormError("");
    const payload = {
      ...buildPayload(values, { includeHeaders: showHeaderEditor }),
      name: values.name.trim(),
      intervalSeconds: Number(values.intervalSeconds),
    };
    try {
      const saved = editing ? await monitorApi.update(monitor.id, payload) : await monitorApi.create(payload);
      navigate(`/monitors/${saved.monitor.id}`, { replace: true });
    } catch (error) {
      if (!applyServerErrors(error, setError)) setFormError(errorMessage(error));
    }
  };

  const onTest = async () => {
    setTestResult(null);
    const valid = await trigger(["url", "method", "timeoutMs", "expectedStatusCodes"]);
    if (!valid) return;
    setTesting(true);
    const outcome = await run(() => monitorApi.test(buildPayload(getValues(), { includeHeaders: showHeaderEditor })));
    setTesting(false);
    if (outcome.ok) setTestResult(outcome.result.result);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-6">
      {formError ? <Notice tone="error">{formError}</Notice> : null}

      <Panel title="Target">
        <div className="grid gap-4 sm:grid-cols-6">
          <TextField
            className="sm:col-span-6"
            label="Name"
            placeholder="Production API"
            error={errors.name?.message}
            {...register("name", { required: "Name is required", maxLength: { value: 100, message: "Use 100 characters or fewer" } })}
          />
          <SelectField className="sm:col-span-2" label="Method" options={METHODS.map((value) => ({ value, label: value }))} {...register("method")} />
          <TextField
            className="sm:col-span-4"
            label="URL"
            type="url"
            placeholder="https://api.example.com/health"
            error={errors.url?.message}
            {...register("url", {
              required: "URL is required",
              pattern: { value: /^https?:\/\/\S+$/i, message: "Enter a full http or https URL" },
              maxLength: { value: 2048, message: "URL is too long" },
            })}
          />
        </div>
      </Panel>

      <Panel title="Schedule and expectations">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Check every" options={INTERVALS} {...register("intervalSeconds")} />
          <TextField
            label="Timeout (ms)"
            type="number"
            hint="Between 1000 and 30000"
            error={errors.timeoutMs?.message}
            {...register("timeoutMs", {
              required: "Timeout is required",
              min: { value: 1000, message: "Minimum is 1000 ms" },
              max: { value: 30000, message: "Maximum is 30000 ms" },
            })}
          />
          <TextField
            label="Expected status codes"
            hint="Separate several with commas"
            error={errors.expectedStatusCodes?.message}
            {...register("expectedStatusCodes", { validate: codesRule })}
          />
          <TextField
            label="Response must contain"
            hint={method === "HEAD" ? "Not available for HEAD requests" : "Optional text to look for in the response body"}
            disabled={method === "HEAD"}
            error={errors.expectedContent?.message}
            {...register("expectedContent", { maxLength: { value: 255, message: "Use 255 characters or fewer" } })}
          />
        </div>
      </Panel>

      <Panel
        title="Request"
        description="Header values are encrypted and never shown again after saving."
        actions={
          showHeaderEditor ? (
            <Button size="sm" onClick={() => append({ name: "", value: "" })} disabled={fields.length >= 20}>
              <Plus className="size-4" aria-hidden="true" />
              Add header
            </Button>
          ) : null
        }
      >
        <div className="flex flex-col gap-4">
          {editing && monitor.headers.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-muted">
                Current headers: {monitor.headers.map((header) => header.name).join(", ")}
              </p>
              <CheckboxField label="Replace all headers" description="Turn on to enter a new set. Leave off to keep the saved headers." {...register("replaceHeaders")} />
            </div>
          ) : null}

          {showHeaderEditor ? (
            fields.length === 0 ? (
              <p className="text-sm text-muted">No custom headers.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {fields.map((field, index) => (
                  <li key={field.id} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_1.5fr_auto]">
                    <TextField
                      aria-label={`Header ${index + 1} name`}
                      placeholder="Authorization"
                      error={errors.headers?.[index]?.name?.message}
                      {...register(`headers.${index}.name`, { required: "Name is required" })}
                    />
                    <Button size="icon" variant="ghost" className="sm:order-3 mt-0.5" aria-label={`Remove header ${index + 1}`} onClick={() => remove(index)}>
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                    <TextField
                      className="col-span-2 sm:col-span-1"
                      aria-label={`Header ${index + 1} value`}
                      placeholder="Value"
                      mono
                      error={errors.headers?.[index]?.value?.message}
                      {...register(`headers.${index}.value`, { required: "Value is required" })}
                    />
                  </li>
                ))}
              </ul>
            )
          ) : null}

          {METHODS_WITH_BODY.includes(method) ? (
            <TextAreaField
              label="Request body"
              mono
              placeholder='{"ping": true}'
              error={errors.requestBody?.message}
              {...register("requestBody", { maxLength: { value: 10000, message: "Use 10000 characters or fewer" } })}
            />
          ) : null}
        </div>
      </Panel>

      {testResult ? (
        <Notice tone={testResult.isSuccess ? "success" : "error"}>
          {testResult.isSuccess
            ? `Reachable: status ${testResult.statusCode} in ${formatMs(testResult.responseTimeMs)}.`
            : `${errorLabel(testResult.errorCode) || "Check failed"}${testResult.statusCode ? ` (status ${testResult.statusCode})` : ""}.`}
        </Notice>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" loading={isSubmitting} disabled={pending}>
          {editing ? "Save changes" : "Create monitor"}
        </Button>
        <Button onClick={onTest} loading={testing} disabled={isSubmitting}>
          Test request
        </Button>
        <Link to={editing ? `/monitors/${monitor.id}` : "/monitors"} className="inline-flex h-9 items-center px-3 text-sm text-muted hover:text-ink">
          Cancel
        </Link>
      </div>
    </form>
  );
}

export function MonitorFormPage() {
  const { id } = useParams();
  const organization = useSelector(selectCurrentOrganization);
  const { data, error, loading, reload } = useRequest(() => (id ? monitorApi.get(id) : Promise.resolve(null)), id || "new");
  const editing = Boolean(id);

  if (!can.writeMonitors(organization.role)) {
    return (
      <>
        <PageHeader title={editing ? "Edit monitor" : "Add monitor"} />
        <Notice tone="warn">Your role is read only. Ask an admin to change your access.</Notice>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={editing ? "Edit monitor" : "Add monitor"}
        description={editing ? "Changing the URL, method or headers resets the monitor status." : "Pick what to watch and how often to check it."}
      />
      {loading ? <PageLoader /> : null}
      {error ? <ErrorState error={error} onRetry={reload} /> : null}
      {!loading && !error ? <MonitorForm monitor={data ? data.monitor : null} /> : null}
    </>
  );
}
