import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router";
import { Plus } from "lucide-react";
import { selectOrganization, setOrganizations, selectCurrentOrganization } from "../../app/organizationSlice.js";
import { organizationApi } from "../../api/endpoints.js";
import { pushToast } from "../../app/toastSlice.js";
import { errorMessage } from "../../utils/errors.js";
import { Modal } from "../../components/Modal.jsx";
import { Button } from "../../components/Button.jsx";
import { TextField } from "../../components/Field.jsx";

export function OrganizationSwitcher({ onNavigate }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const items = useSelector((state) => state.organization.items);
  const current = useSelector(selectCurrentOrganization);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const onSwitch = async (event) => {
    const id = event.target.value;
    dispatch(selectOrganization(id));
    navigate("/");
    onNavigate?.();
    try {
      await organizationApi.switchTo(id);
    } catch (switchError) {
      dispatch(pushToast(errorMessage(switchError), "error"));
    }
  };

  const onCreate = async (event) => {
    event.preventDefault();
    setError("");
    setPending(true);
    try {
      const { organization } = await organizationApi.create({ name: name.trim() });
      const { organizations } = await organizationApi.list();
      dispatch(setOrganizations(organizations));
      dispatch(selectOrganization(organization.id));
      dispatch(pushToast("Organization created"));
      setCreating(false);
      setName("");
      navigate("/");
      onNavigate?.();
    } catch (createError) {
      setError(errorMessage(createError));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col gap-1.5 px-0.5">
      <label htmlFor="org-switcher" className="px-2 text-xs text-muted">
        Organization
      </label>
      <div className="flex gap-1.5">
        <select
          id="org-switcher"
          value={current?.id || ""}
          onChange={onSwitch}
          className="h-9 min-w-0 flex-1 rounded-control border border-line bg-surface px-2.5 text-sm"
        >
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
              {item.isPersonal ? " (personal)" : ""}
            </option>
          ))}
        </select>
        <Button size="icon" aria-label="Create organization" onClick={() => setCreating(true)}>
          <Plus className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <Modal
        open={creating}
        title="Create organization"
        onClose={() => setCreating(false)}
        footer={
          <>
            <Button onClick={() => setCreating(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="create-org-form" loading={pending}>
              Create organization
            </Button>
          </>
        }
      >
        <form id="create-org-form" onSubmit={onCreate} className="flex flex-col gap-3">
          <TextField label="Name" value={name} onChange={(event) => setName(event.target.value)} maxLength={100} required error={error} data-autofocus />
        </form>
      </Modal>
    </div>
  );
}
