"use client";

import { AdminPage, StatList } from "@/features/admin/components/common";
import { useSession } from "@/features/auth/api/session";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import { ACCOUNT, ADMIN_TERMS, ROLE_LABEL } from "@/shared/content";
import { CollapsibleSection } from "@/shared/ui/disclosure";
import { Section, SectionHeader } from "@/shared/ui/section";

/** The signed-in admin's own account: who you are signed in as, and a password change. */
export function AccountScreen() {
  const { data: user } = useSession();
  return (
    <AdminPage title={ADMIN_TERMS.account} width="narrow">
      {user ? (
        <Section aria-labelledby="acct-who">
          <SectionHeader id="acct-who" title="Signed in as" />
          <StatList
            items={[
              { label: "Name", value: user.display_name },
              { label: "Email", value: user.email },
              { label: "Role", value: ROLE_LABEL[user.role as keyof typeof ROLE_LABEL] ?? user.role },
            ]}
          />
        </Section>
      ) : null}
      <CollapsibleSection title={ACCOUNT.changePasswordTitle} summary="Update the password you sign in with.">
        <ChangePasswordForm idPrefix="admin-pw" />
      </CollapsibleSection>
    </AdminPage>
  );
}
