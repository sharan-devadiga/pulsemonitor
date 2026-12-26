import { useState } from "react";
import { useSelector } from "react-redux";
import { organizationApi } from "../../api/endpoints.js";
import { selectCurrentOrganization } from "../../app/organizationSlice.js";
import { PageHeader, Panel } from "../../components/layout.jsx";
import { tableClasses } from "../../utils/tableClasses.js";
import { ErrorState, PageLoader } from "../../components/feedback.jsx";
import { ConfirmDialog } from "../../components/ConfirmDialog.jsx";
import { Button } from "../../components/Button.jsx";
import { inputClass } from "../../components/Field.jsx";
import { useRequest } from "../../utils/useRequest.js";
import { useAction } from "../../utils/useAction.js";
import { INVITE_ROLE_OPTIONS, ROLE_OPTIONS, can } from "../../utils/roles.js";
import { formatDateTime } from "../../utils/format.js";

export function MembersPage() {
  const organization = useSelector(selectCurrentOrganization);
  const userId = useSelector((state) => state.auth.user.id);
  const { data, error, loading, reload } = useRequest(() => organizationApi.members());
  const { pending, run } = useAction();
  const [removing, setRemoving] = useState(null);
  const [promoting, setPromoting] = useState(null);

  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const isOwner = organization.role === "owner";
  const canManage = can.manageMembers(organization.role);
  const roleChoices = isOwner ? ROLE_OPTIONS : INVITE_ROLE_OPTIONS;

  const changeRole = async (member, role) => {
    if (role === "owner") {
      setPromoting(member);
      return;
    }
    const result = await run(() => organizationApi.updateMember(member.userId, { role }), "Role updated");
    if (result.ok) reload();
  };

  const confirmPromote = async () => {
    const result = await run(() => organizationApi.updateMember(promoting.userId, { role: "owner" }), "Ownership transferred");
    if (result.ok) {
      setPromoting(null);
      reload();
    }
  };

  const confirmRemove = async () => {
    const result = await run(() => organizationApi.removeMember(removing.userId), "Member removed");
    if (result.ok) {
      setRemoving(null);
      reload();
    }
  };

  return (
    <>
      <PageHeader title="Members" description={`${data.members.length} people in ${organization.name}.`} />
      <Panel flush>
        <div className={tableClasses.wrap}>
          <table className={tableClasses.table}>
            <thead className={tableClasses.head}>
              <tr>
                <th className={tableClasses.th}>Member</th>
                <th className={tableClasses.th}>Role</th>
                <th className={tableClasses.th}>Joined</th>
                <th className={`${tableClasses.th} text-right`}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.members.map((member) => {
                const isSelf = member.userId === userId;
                const locked = !canManage || isSelf || (member.role === "owner" && !isOwner);
                return (
                  <tr key={member.userId} className={tableClasses.row}>
                    <td className={tableClasses.td}>
                      <p className="font-medium">
                        {member.name}
                        {isSelf ? <span className="ml-2 text-xs text-muted">you</span> : null}
                      </p>
                      <p className="text-xs text-muted">{member.email}</p>
                    </td>
                    <td className={tableClasses.td}>
                      {locked ? (
                        <span className="capitalize">{member.role}</span>
                      ) : (
                        <select
                          aria-label={`Role for ${member.name}`}
                          value={member.role}
                          disabled={pending}
                          onChange={(event) => changeRole(member, event.target.value)}
                          className={`${inputClass} w-32 capitalize`}
                        >
                          {roleChoices.map((role) => (
                            <option key={role} value={role} className="capitalize">
                              {role}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className={`${tableClasses.td} text-muted`}>{formatDateTime(member.joinedAt)}</td>
                    <td className={`${tableClasses.td} text-right`}>
                      {!locked ? (
                        <Button size="sm" onClick={() => setRemoving(member)}>
                          Remove
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <ConfirmDialog
        open={Boolean(removing)}
        title="Remove member"
        description={removing ? `Remove ${removing.name} from ${organization.name}? They lose access immediately.` : ""}
        confirmLabel="Remove member"
        loading={pending}
        onConfirm={confirmRemove}
        onClose={() => setRemoving(null)}
      />

      <ConfirmDialog
        open={Boolean(promoting)}
        title="Transfer ownership"
        description={promoting ? `Make ${promoting.name} an owner? You will become an admin.` : ""}
        confirmLabel="Transfer ownership"
        tone="primary"
        loading={pending}
        onConfirm={confirmPromote}
        onClose={() => setPromoting(null)}
      />
    </>
  );
}
