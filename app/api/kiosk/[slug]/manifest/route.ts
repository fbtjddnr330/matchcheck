import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const supabase = supabaseAdmin();

  const { data: academy } = await supabase
    .from("academies")
    .select("name")
    .eq("slug", slug)
    .single();

  const name = academy?.name ? `${academy.name} 키오스크` : "매치체크 키오스크";

  return NextResponse.json(
    {
      name,
      short_name: "매치체크",
      start_url: `/kiosk/${slug}`,
      scope: `/kiosk/${slug}`,
      display: "fullscreen",
      orientation: "any",
      background_color: "#0f131c",
      theme_color: "#0f131c",
      icons: [
        {
          src: "/logo.jpg",
          sizes: "800x800",
          type: "image/jpeg",
          purpose: "any",
        },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json" } }
  );
}
