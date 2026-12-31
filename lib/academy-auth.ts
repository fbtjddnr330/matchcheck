import { SupabaseClient } from "@supabase/supabase-js";

export type AcademyRole = "owner" | "staff";

export type Academy = {
  id: string;
  slug: string;
  name: string;
  checkin_mode: string;
  contact_phone: string | null;
  student_count: number | null;
  notifications_enabled: boolean | null;
  notification_tagline: string | null;
  prompt_template: string | null;
  example_messages: string | null;
  created_at: string;
  plan: string;
  roster_sheet_url: string | null;
  roster_sheet_tab_pattern: string | null;
  roster_sheet_name_col: number | null;
  roster_sheet_phone_col: number | null;
  payment_sheet_url: string | null;
  payment_sheet_tab: string | null;
};

export async function getAcademyForUser(
  supabase: SupabaseClient,
  userId: string,
  userEmail: string | null
): Promise<{ academy: Academy; role: AcademyRole } | null> {
  const { data: membership } = await supabase
    .from("academy_members")
    .select("role, academies(*)")
    .eq("user_id", userId)
    .maybeSingle();

  if (membership?.academies) {
    return {
      academy: membership.academies as unknown as Academy,
      role: membership.role as AcademyRole,
    };
  }

  if (userEmail) {
    const { data: invite } = await supabase
      .from("academy_members")
      .select("id, role, academies(*)")
      .is("user_id", null)
      .eq("email", userEmail.toLowerCase())
      .maybeSingle();

    if (invite?.academies) {
      await supabase
        .from("academy_members")
        .update({ user_id: userId, joined_at: new Date().toISOString() })
        .eq("id", invite.id);

      return {
        academy: invite.academies as unknown as Academy,
        role: invite.role as AcademyRole,
      };
    }
  }

  return null;
}
