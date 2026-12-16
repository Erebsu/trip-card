import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PublicTripPostcard, type PublicTripPayload } from "@/components/public-trip-postcard";
import { isSupabaseConfigured, mapPublicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/trips";

export const metadata: Metadata = {
  title: "公开旅行",
};

export default function PublicTripPage({ params }: PageProps<"/t/[id]">) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col">
      <Suspense fallback={<p className="py-16 text-center text-ink-soft">正在打开公开旅行…</p>}>
        {params.then(({ id }) => (
          <PublicTrip id={id} />
        ))}
      </Suspense>
    </div>
  );
}

async function PublicTrip({ id }: { id: string }) {
  if (!isSupabaseConfigured() || !uuidSchema.safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_trip", { p_trip_id: id });
  if (error || !data) notFound();

  return (
    <PublicTripPostcard
      trip={data as PublicTripPayload}
      mapConfig={mapPublicEnv()}
      eyebrow="PUBLIC POSTCARD"
      footerText="Trip Card · 公开旅行记录"
    />
  );
}
