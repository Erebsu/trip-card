"use client";

import { useActionState } from "react";
import {
  addJournalEntry,
  deleteJournalEntry,
  deleteTripPhoto,
  setTripCoverPhoto,
  updateJournalEntry,
  uploadTripPhoto,
} from "@/app/trips/media-actions";
import { FormMessage, SubmitButton, useEditFormAction } from "@/components/form";
import { initialFormState } from "@/lib/form-state";
import type { PlaceSummary, TripDaySummary } from "@/lib/maps/types";
import type { JournalEntrySummary, PhotoSummary } from "@/lib/phase6";

export function TripMediaPanel({
  tripId,
  coverPath,
  photos,
  journals,
  places,
  days,
  canEdit,
}: {
  tripId: string;
  coverPath: string | null;
  photos: PhotoSummary[];
  journals: JournalEntrySummary[];
  places: PlaceSummary[];
  days: TripDaySummary[];
  canEdit: boolean;
}) {
  const [uploadState, uploadAction] = useActionState(uploadTripPhoto, initialFormState);
  const [coverState, coverAction] = useActionState(setTripCoverPhoto, initialFormState);
  const [journalAddState, journalAddAction] = useActionState(addJournalEntry, initialFormState);

  const placeById = new Map(places.map((p) => [p.id, p.name]));
  const dayById = new Map(days.map((d) => [d.id, `Day ${d.dayIndex}`]));

  return (
    <div className="flex flex-col gap-6">
      {/* Photo Gallery Section */}
      <section className="tc-card flex flex-col gap-4 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-serif text-lg font-semibold">旅途相册</h3>
            <p className="text-xs text-ink-soft">上传照片并可指定任意一张作为明信片实景封面。</p>
          </div>
          {canEdit && coverPath && (
            <form action={coverAction}>
              <input type="hidden" name="tripId" value={tripId} />
              <input type="hidden" name="storagePath" value="" />
              <button
                type="submit"
                className="rounded-full border border-line bg-paper px-3 py-1 text-xs font-medium text-ink-soft hover:border-accent hover:text-accent"
              >
                切回插画封面
              </button>
            </form>
          )}
        </div>

        <FormMessage state={coverState} />

        {photos.length > 0 ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {photos.map((ph) => {
              const isCover = coverPath === ph.storagePath;
              const tags = [
                ph.dayId ? dayById.get(ph.dayId) : null,
                ph.placeId ? placeById.get(ph.placeId) : null,
                ph.takenAt,
              ].filter(Boolean);

              return (
                <PhotoTile
                  key={ph.id}
                  tripId={tripId}
                  photo={ph}
                  isCover={isCover}
                  tags={tags as string[]}
                  canEdit={canEdit}
                />
              );
            })}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-line bg-paper/60 px-4 py-6 text-center text-xs text-ink-soft">
            还没有旅途照片。{canEdit && "在下方选择照片即可上传（JPG / PNG / WebP，单张 ≤ 5 MB）。"}
          </p>
        )}

        {canEdit && (
          <form action={uploadAction} className="flex flex-col gap-3 border-t border-dashed border-line pt-4">
            <FormMessage state={uploadState} />
            <input type="hidden" name="tripId" value={tripId} />
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-ink">上传新照片</span>
              <input
                name="photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                required
                className="rounded-xl border border-line bg-paper px-3 py-2 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-accent/10 file:px-2.5 file:py-1 file:font-semibold file:text-accent"
              />
            </label>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs">
                <span className="text-ink-soft">照片说明（可选）</span>
                <input
                  name="caption"
                  maxLength={500}
                  placeholder="例如：傍晚金光穿洞"
                  className="rounded-xl border border-line bg-paper px-3 py-1.5 text-sm outline-none focus:border-accent"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="text-ink-soft">拍摄日期（可选）</span>
                <input
                  name="takenAt"
                  type="date"
                  className="rounded-xl border border-line bg-paper px-3 py-1.5 text-sm outline-none focus:border-accent"
                />
              </label>
            </div>
            {(days.length > 0 || places.length > 0) && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {days.length > 0 && (
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="text-ink-soft">关联日程（可选）</span>
                    <select
                      name="dayId"
                      className="rounded-xl border border-line bg-paper px-3 py-1.5 text-sm outline-none focus:border-accent"
                    >
                      <option value="">不关联</option>
                      {days.map((d) => (
                        <option key={d.id} value={d.id}>
                          Day {d.dayIndex} {d.title ? `· ${d.title}` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {places.length > 0 && (
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="text-ink-soft">关联地标（可选）</span>
                    <select
                      name="placeId"
                      className="rounded-xl border border-line bg-paper px-3 py-1.5 text-sm outline-none focus:border-accent"
                    >
                      <option value="">不关联</option>
                      {places.map((p, i) => (
                        <option key={p.id} value={p.id}>
                          {i + 1}. {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}
            <div>
              <SubmitButton>上传照片</SubmitButton>
            </div>
          </form>
        )}
      </section>

      {/* Travel Journal Section */}
      <section className="tc-card flex flex-col gap-4 rounded-2xl p-4 sm:p-5">
        <div>
          <h3 className="font-serif text-lg font-semibold">旅途手记</h3>
          <p className="text-xs text-ink-soft">写下路上的故事与随笔，会展示在明信片主页底部。</p>
        </div>

        {journals.length > 0 ? (
          <div className="flex flex-col gap-3">
            {journals.map((je) => {
              const tags = [
                je.dayId ? dayById.get(je.dayId) : null,
                je.placeId ? placeById.get(je.placeId) : null,
              ].filter(Boolean);
              return (
                <JournalCard
                  key={je.id}
                  tripId={tripId}
                  entry={je}
                  tags={tags as string[]}
                  canEdit={canEdit}
                />
              );
            })}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-line bg-paper/60 px-4 py-6 text-center text-xs text-ink-soft">
            还没有写下旅途手记。
          </p>
        )}

        {canEdit && (
          <form action={journalAddAction} className="flex flex-col gap-3 border-t border-dashed border-line pt-4">
            <FormMessage state={journalAddState} />
            <input type="hidden" name="tripId" value={tripId} />
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-ink-soft">手记小标题（可选）</span>
              <input
                name="title"
                maxLength={120}
                placeholder="例如：雪落净月潭的午后"
                className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-ink-soft">正文</span>
              <textarea
                name="body"
                required
                maxLength={8000}
                rows={4}
                placeholder="记录这一刻的见闻、心情或避坑贴士…"
                className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
              />
            </label>
            {(days.length > 0 || places.length > 0) && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {days.length > 0 && (
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="text-ink-soft">关联日程（可选）</span>
                    <select
                      name="dayId"
                      className="rounded-xl border border-line bg-paper px-3 py-1.5 text-sm outline-none focus:border-accent"
                    >
                      <option value="">不关联</option>
                      {days.map((d) => (
                        <option key={d.id} value={d.id}>
                          Day {d.dayIndex}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {places.length > 0 && (
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="text-ink-soft">关联地标（可选）</span>
                    <select
                      name="placeId"
                      className="rounded-xl border border-line bg-paper px-3 py-1.5 text-sm outline-none focus:border-accent"
                    >
                      <option value="">不关联</option>
                      {places.map((p, i) => (
                        <option key={p.id} value={p.id}>
                          {i + 1}. {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}
            <div>
              <SubmitButton>发布手记</SubmitButton>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}

function PhotoTile({
  tripId,
  photo,
  isCover,
  tags,
  canEdit,
}: {
  tripId: string;
  photo: PhotoSummary;
  isCover: boolean;
  tags: string[];
  canEdit: boolean;
}) {
  const [, coverAction] = useActionState(setTripCoverPhoto, initialFormState);
  const [, deleteAction] = useActionState(deleteTripPhoto, initialFormState);

  return (
    <li className="flex flex-col overflow-hidden rounded-2xl border border-line bg-paper">
      {photo.url && (
        <a href={photo.url} target="_blank" rel="noopener noreferrer" className="relative block aspect-[4/3] overflow-hidden bg-ink/5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photo.url}
            alt={photo.caption ?? "旅途照片"}
            referrerPolicy="no-referrer"
            className="size-full object-cover transition duration-300 hover:scale-105"
          />
          {isCover && (
            <span className="absolute left-2 top-2 rounded-full bg-accent px-2.5 py-0.5 text-[10px] font-semibold text-accent-ink shadow-xs">
              当前封面
            </span>
          )}
        </a>
      )}
      <div className="flex flex-1 flex-col justify-between gap-2 p-3 text-xs">
        <div>
          {photo.caption && <p className="font-medium text-ink break-words">{photo.caption}</p>}
          {tags.length > 0 && <p className="mt-0.5 text-[11px] text-ink-soft">{tags.join(" · ")}</p>}
        </div>
        {canEdit && (
          <div className="flex items-center justify-between gap-2 border-t border-line/70 pt-2">
            {!isCover ? (
              <form action={coverAction}>
                <input type="hidden" name="tripId" value={tripId} />
                <input type="hidden" name="storagePath" value={photo.storagePath} />
                <button type="submit" className="font-medium text-accent hover:underline">
                  设为封面
                </button>
              </form>
            ) : (
              <span className="text-ok font-medium">封面使用中</span>
            )}
            <form action={deleteAction}>
              <input type="hidden" name="id" value={photo.id} />
              <input type="hidden" name="tripId" value={tripId} />
              <button type="submit" className="text-danger hover:underline">
                删除
              </button>
            </form>
          </div>
        )}
      </div>
    </li>
  );
}

function JournalCard({
  tripId,
  entry,
  tags,
  canEdit,
}: {
  tripId: string;
  entry: JournalEntrySummary;
  tags: string[];
  canEdit: boolean;
}) {
  const [editState, onEditSubmit, editPending] = useEditFormAction(updateJournalEntry, initialFormState);
  const [, deleteAction] = useActionState(deleteJournalEntry, initialFormState);

  return (
    <article className="rounded-2xl border border-line bg-paper p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        {entry.title && <h4 className="font-serif text-base font-semibold">{entry.title}</h4>}
        <span className="text-[11px] text-ink-soft">
          {[...tags, new Date(entry.createdAt).toLocaleDateString("zh-CN")].join(" · ")}
        </span>
      </div>
      <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap text-ink/90">{entry.body}</p>
      {canEdit && (
        <details className="mt-2.5 text-xs">
          <summary className="cursor-pointer text-ink-soft select-none hover:text-ink">编辑 / 删除</summary>
          <div className="mt-2 flex flex-col gap-2.5 rounded-xl border border-line bg-paper-raised p-3">
            <FormMessage state={editState} />
            <form onSubmit={onEditSubmit} className="flex flex-col gap-2">
              <input type="hidden" name="id" value={entry.id} />
              <input type="hidden" name="tripId" value={tripId} />
              <input
                name="title"
                defaultValue={entry.title ?? ""}
                maxLength={120}
                placeholder="小标题"
                className="rounded-lg border border-line bg-paper px-2.5 py-1.5 text-sm outline-none focus:border-accent"
              />
              <textarea
                name="body"
                defaultValue={entry.body}
                required
                maxLength={8000}
                rows={3}
                className="rounded-lg border border-line bg-paper px-2.5 py-1.5 text-sm outline-none focus:border-accent"
              />
              <div>
                <SubmitButton pending={editPending}>保存手记</SubmitButton>
              </div>
            </form>
            <form action={deleteAction} className="border-t border-line pt-2">
              <input type="hidden" name="id" value={entry.id} />
              <input type="hidden" name="tripId" value={tripId} />
              <SubmitButton variant="danger">删除这篇手记</SubmitButton>
            </form>
          </div>
        </details>
      )}
    </article>
  );
}
