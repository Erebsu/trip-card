import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { PageMotion } from "@/components/page-motion";
import {
  TripCollabPanel,
  type CollaboratorRow,
  type PendingInvitationRow,
} from "@/components/collab/trip-collab-panel";
import { TripMediaPanel } from "@/components/media/trip-media-panel";
import { PostcardHero } from "@/components/postcard-art";
import { TripWorkbench } from "@/components/trip-workbench";
import { Badge, Notice } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { cardStatusLabel, type CardStatus } from "@/lib/cards";
import { mapPublicEnv } from "@/lib/env";
import {
  fromDbItineraryItem,
  fromDbPlace,
  fromDbTripDay,
  fromDbTripRoute,
  type DbItineraryItemRow,
  type DbPlaceRow,
  type DbTripDayRow,
  type DbTripRouteRow,
} from "@/lib/maps/types";
import {
  fromDbJournalEntry,
  fromDbPhoto,
  type DbJournalEntryRow,
  type DbPhotoRow,
} from "@/lib/phase6";
import { publicStorageUrl } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";
import {
  formatDateRange,
  roleLabel,
  statusLabel,
  uuidSchema,
  visibilityLabel,
  type PostcardStyleId,
  type TripRole,
  type TripStatus,
  type TripVisibility,
} from "@/lib/trips";
import { deleteTrip, restoreTrip, setArchived, trashTrip } from "../actions";
import { TripForm } from "../forms";

export const metadata: Metadata = { title: "旅行工作台" };

export default function TripPage({ params, searchParams }: PageProps<"/trips/[id]">) {
  return (
    <PageMotion className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <Link href="/trips" className="text-sm text-ink-soft hover:text-accent">
          ← 返回我的旅行
        </Link>
      </div>
      <Suspense fallback={<p className="text-ink-soft">正在打开旅行工作台…</p>}>
        {Promise.all([params, searchParams]).then(([p, sp]) => (
          <TripDetail
            id={p.id}
            created={sp.created === "1"}
            restored={sp.restored === "1"}
            joined={sp.joined === "1"}
          />
        ))}
      </Suspense>
    </PageMotion>
  );
}

type Trip = {
  id: string;
  owner_id: string;
  title: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  summary: string | null;
  cover_path: string | null;
  share_token_hash: string | null;
  visibility: TripVisibility;
  status: TripStatus;
  postcard_style: PostcardStyleId | null;
  tags: string[] | null;
};

async function TripDetail({
  id,
  created,
  restored,
  joined,
}: {
  id: string;
  created: boolean;
  restored: boolean;
  joined: boolean;
}) {
  if (!uuidSchema.safeParse(id).success) notFound();
  const user = await requireUser(`/trips/${id}`);
  const supabase = await createClient();

  const [
    { data: trip },
    { data: allMembers },
    { data: cards },
    { data: placeRows },
    { data: dayRows },
    { data: itemRows },
    { data: routeRows },
    { data: photoRows },
    { data: journalRows },
    { data: inviteRows },
  ] = await Promise.all([
    supabase
      .from("trips")
      .select("id, owner_id, title, destination, start_date, end_date, summary, cover_path, share_token_hash, visibility, status, postcard_style, tags")
      .eq("id", id)
      .maybeSingle<Trip>(),
    supabase
      .from("trip_members")
      .select("user_id, role, profile:profiles!trip_members_user_id_fkey(display_name, username)")
      .eq("trip_id", id)
      .order("created_at"),
    supabase.from("cards").select("id, card_name, status").eq("active_trip_id", id).order("created_at"),
    supabase
      .from("places")
      .select("id, name, address, lng, lat, coord_system, region, provider, provider_place_id, category, note, sort_order, kind, rating, price")
      .eq("trip_id", id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("trip_days")
      .select("id, day_index, trip_date, title, summary")
      .eq("trip_id", id)
      .order("day_index", { ascending: true }),
    supabase
      .from("itinerary_items")
      .select("id, day_id, place_id, title, start_time, duration_minutes, note, sort_order")
      .eq("trip_id", id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("trip_routes")
      .select("id, day_id, from_place_id, to_place_id, mode, provider, distance_meters, duration_seconds, polyline, coord_system")
      .eq("trip_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("photos")
      .select("id, day_id, place_id, storage_path, caption, taken_at, sort_order")
      .eq("trip_id", id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("journal_entries")
      .select("id, day_id, place_id, title, body, created_at")
      .eq("trip_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("trip_invitations")
      .select("id, role, note, expires_at")
      .eq("trip_id", id)
      .order("created_at", { ascending: false }),
  ]);
  // RLS returns nothing for trips the user can't see; don't reveal whether it exists.
  if (!trip) notFound();

  const places = ((placeRows ?? []) as DbPlaceRow[]).map(fromDbPlace);
  const allItems = ((itemRows ?? []) as DbItineraryItemRow[]).map(fromDbItineraryItem);
  const days = ((dayRows ?? []) as DbTripDayRow[]).map((d) =>
    fromDbTripDay(
      d,
      allItems.filter((it) => it.dayId === d.id),
    ),
  );
  const routes = ((routeRows ?? []) as DbTripRouteRow[]).map(fromDbTripRoute);
  const photos = ((photoRows ?? []) as DbPhotoRow[]).map(fromDbPhoto);
  const journals = ((journalRows ?? []) as DbJournalEntryRow[]).map(fromDbJournalEntry);
  const mapConfig = mapPublicEnv();
  const coverUrl = publicStorageUrl("trip-media", trip.cover_path);

  const membership = (allMembers ?? []).find((m) => m.user_id === user.id);
  const role: TripRole = trip.owner_id === user.id ? "owner" : ((membership?.role as TripRole) ?? "viewer");
  const isOwner = role === "owner";
  const canEdit = role !== "viewer" && trip.status !== "trashed";
  const dates = formatDateRange(trip.start_date, trip.end_date);
  const idField = { id: trip.id };

  const collaborators: CollaboratorRow[] = (allMembers ?? []).map((m) => {
    const prof = Array.isArray(m.profile) ? m.profile[0] : m.profile;
    return {
      userId: m.user_id,
      role: m.role as "editor" | "viewer",
      displayName: prof?.display_name ?? null,
      username: prof?.username ?? null,
    };
  });

  const invitations: PendingInvitationRow[] = (inviteRows ?? []).map((r) => ({
    id: r.id,
    role: r.role as "editor" | "viewer",
    note: r.note,
    expiresAt: r.expires_at,
  }));

  const mediaSlot = (
    <TripMediaPanel
      tripId={trip.id}
      coverPath={trip.cover_path}
      photos={photos}
      journals={journals}
      places={places}
      days={days}
      canEdit={canEdit}
    />
  );

  const settingsSlot = (
    <>
      {trip.status !== "trashed" && (
        <TripCollabPanel
          tripId={trip.id}
          currentUserId={user.id}
          isOwner={isOwner}
          visibility={trip.visibility}
          hasShareLink={Boolean(trip.share_token_hash)}
          collaborators={collaborators}
          invitations={invitations}
        />
      )}

      <div className="tc-card flex flex-col gap-4 rounded-2xl p-5">
        <h2 className="font-serif text-lg font-semibold">NFC 卡片</h2>
        {cards?.length ? (
          <ul className="flex flex-col gap-2">
            {cards.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/cards/${c.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-line bg-paper px-3.5 py-2.5 transition hover:border-accent"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <span
                      aria-hidden
                      className={`inline-block size-2 rounded-full ${
                        c.status === "active" ? "bg-ok" : "bg-danger"
                      }`}
                    />
                    {c.card_name ?? "未命名卡片"}
                  </span>
                  <Badge tone={c.status === "active" ? "ok" : "danger"}>{cardStatusLabel[c.status as CardStatus]}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">
            还没有卡片绑定这段旅行。
            {trip.status !== "trashed" && role !== "viewer" && (
              <>
                {" "}
                <Link href="/cards" className="font-semibold text-accent hover:underline">
                  去绑定一张卡 →
                </Link>
              </>
            )}
          </p>
        )}
        {Boolean(cards?.length) && trip.visibility === "private" && trip.status !== "trashed" && (
          <Notice>
            这段旅行目前是“私密”的：别人碰卡看不到内容。
            {isOwner && "在下方把“谁能看到”改成“仅限链接”或“公开”即可。"}
          </Notice>
        )}
      </div>

      <div className="tc-card flex flex-col gap-4 rounded-2xl p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-serif text-lg font-semibold">基本信息</h2>
          {!canEdit && role === "viewer" && <Badge>只读成员</Badge>}
        </div>
        {canEdit ? (
          <TripForm
            canChangeVisibility={isOwner}
            values={{
              id: trip.id,
              title: trip.title,
              destination: trip.destination ?? "",
              startDate: trip.start_date ?? "",
              endDate: trip.end_date ?? "",
              summary: trip.summary ?? "",
              visibility: trip.visibility,
              postcardStyle: trip.postcard_style ?? "",
              tags: trip.tags ?? [],
            }}
          />
        ) : (
          <dl className="grid gap-3 text-sm">
            <div>
              <dt className="text-ink-soft">目的地</dt>
              <dd>{trip.destination ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-ink-soft">日期</dt>
              <dd>{dates ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-ink-soft">简介</dt>
              <dd className="whitespace-pre-wrap">{trip.summary ?? "—"}</dd>
            </div>
          </dl>
        )}
      </div>

      {isOwner && trip.status !== "trashed" && (
        <div className="tc-card flex flex-col gap-5 rounded-2xl p-5">
          <div className="flex flex-col gap-2">
            <h2 className="font-serif text-base font-semibold">
              {trip.status === "archived" ? "已归档" : "归档旅行"}
            </h2>
            <p className="text-xs text-ink-soft">
              {trip.status === "archived"
                ? "归档的旅行仍可打开和编辑，卡片照常展示。"
                : "旅行结束后归档，它会从“进行中”列表移到“已归档”，卡片照常展示。"}
            </p>
            <ActionForm
              action={setArchived}
              hidden={{ ...idField, archived: trip.status === "archived" ? "0" : "1" }}
              label={trip.status === "archived" ? "取消归档" : "归档旅行"}
            />
          </div>

          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <h2 className="font-serif text-base font-semibold text-danger">移入回收站</h2>
            <p className="text-xs text-ink-soft">移入回收站后可以随时恢复。</p>
            <ActionForm
              action={trashTrip}
              hidden={idField}
              label="移入回收站"
              variant="danger"
              confirm={
                cards?.length
                  ? `有 ${cards.length} 张卡片绑定了这个旅行，移入回收站后它们暂时不显示内容；恢复后自动回来。`
                  : "移入回收站后，协作者暂时看不到它。你可以随时恢复。"
              }
            />
          </div>
        </div>
      )}
    </>
  );

  return (
    <div className="flex flex-col gap-6">
      <PostcardHero
        key={trip.postcard_style ?? "auto"}
        compact
        title={trip.title}
        destination={trip.destination}
        dates={dates}
        coverUrl={coverUrl}
        initialTheme={trip.postcard_style ?? undefined}
        eyebrow="TRIP WORKBENCH"
        badges={
          <>
            <span className="rounded-full bg-black/25 px-2.5 py-0.5 text-xs font-medium text-white backdrop-blur-sm">
              {statusLabel[trip.status]} · {visibilityLabel[trip.visibility]}
            </span>
            {places.length > 0 && (
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-medium text-white backdrop-blur-sm">
                {places.length} 个点亮地标
              </span>
            )}
            {Boolean(cards?.length) && (
              <span className="rounded-full bg-[#2c6e50]/85 px-2.5 py-0.5 text-xs font-medium text-[#e4f9ee]">
                {cards!.length} 张 NFC 卡展示中
              </span>
            )}
            {!isOwner && (
              <span className="rounded-full bg-white/25 px-2.5 py-0.5 text-xs font-medium text-white">
                {roleLabel[role]}
              </span>
            )}
          </>
        }
      />

      {created && (
        <Notice tone="ok">
          旅行已创建！现在可以在左侧地图或右侧搜索添加地标；想让别人碰卡就能看到它？去{" "}
          <Link href="/cards" className="font-semibold underline">
            卡片管理
          </Link>{" "}
          绑定一张卡。
        </Notice>
      )}

      {joined && <Notice tone="ok">已加入这段旅行的协作团队！</Notice>}

      {restored && trip.status !== "trashed" && (
        <Notice tone="ok">旅行已从回收站恢复，绑定它的卡片也恢复展示了。</Notice>
      )}

      {trip.status === "trashed" && isOwner && (
        <div className="tc-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border-danger/40 p-4">
          <p className="text-sm text-danger">此旅行在回收站中，绑定它的卡片暂时不显示内容。</p>
          <div className="flex flex-wrap gap-2">
            <ActionForm action={restoreTrip} hidden={idField} label="恢复旅行" variant="primary" />
            <ActionForm
              action={deleteTrip}
              hidden={idField}
              label="永久删除"
              variant="danger"
              confirm="永久删除后无法找回。绑定这个旅行的卡片会变成“未绑定”。"
            />
          </div>
        </div>
      )}

      <TripWorkbench
        tripId={trip.id}
        destination={trip.destination}
        startDate={trip.start_date}
        places={places}
        days={days}
        routes={routes}
        cardCount={cards?.length ?? 0}
        mediaCount={photos.length + journals.length}
        canEdit={canEdit}
        mapConfig={mapConfig}
        mediaSlot={mediaSlot}
        settingsSlot={settingsSlot}
      />
    </div>
  );
}
