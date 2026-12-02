"use client";

import Link from "next/link";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { NotificationItem, Page } from "@sulong/contracts";
import { ACTIONS, TERMS } from "@/shared/content";
import { api } from "@/shared/lib/api";
import { qk } from "@/shared/lib/query";
import { clockTime, shortDate } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { PageHeader, Section } from "@/shared/ui/section";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { Content } from "@/shared/components/app-shell";

/** B20 Notifications. No pop-ups; unread is shown with a dot and the word "Unread". */
export function NotificationsScreen() {
  const qc = useQueryClient();
  const q = useInfiniteQuery({
    queryKey: [...qk.notifications, "all"],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      api.get<Page<NotificationItem>>("/me/notifications", { signal, query: { cursor: pageParam, limit: 25 } }),
    getNextPageParam: (last) => last.next_cursor,
  });
  const markRead = useMutation({
    mutationFn: (id: string) => api.post<void>(`/me/notifications/${id}/read`),
    onSettled: () => void qc.invalidateQueries({ queryKey: qk.notifications }),
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <Content wide={false}>
      <PageHeader title={TERMS.notifications} />
      <Section aria-label={TERMS.notifications} busy={q.isPending} className="py-1">
        {q.isPending ? (
          <SkeletonRows rows={3} />
        ) : q.isError && !q.data ? (
          <div className="py-3">
            <ErrorState message="We couldn't load your notifications." error={q.error} onRetry={() => void q.refetch()} retrying={q.isRefetching} />
          </div>
        ) : items.length === 0 ? (
          <EmptyState className="py-4">Exam reminders and updates appear here. Nothing new right now.</EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {items.map((n) => {
              const body = (
                <>
                  <span aria-hidden className={cn("mt-2 size-[7px] shrink-0", !n.read ? "bg-primary" : "bg-transparent")} />
                  <span className="min-w-0 flex-1">
                    {!n.read ? (
                      <span className="label block text-primary">
                        Unread<span className="sr-only">: </span>
                      </span>
                    ) : null}
                    <span className={cn("block", !n.read && "font-bold")}>{n.title}</span>
                    <span className={cn("text-sm text-ink-2", n.link ? "line-clamp-2" : "block")}>{n.body}</span>
                    <span className="block text-xs text-ink-3">
                      {shortDate(n.created_at)} · <span className="measure font-normal">{clockTime(n.created_at)}</span>
                    </span>
                  </span>
                </>
              );
              const onOpen = () => !n.read && markRead.mutate(n.id);
              return (
                <li key={n.id}>
                  {n.link ? (
                    <Link href={n.link} onClick={onOpen} className="flex min-h-16 items-start gap-3 py-3 no-underline hover:[&_.font-bold]:underline">
                      {body}
                    </Link>
                  ) : (
                    <button type="button" onClick={onOpen} className="flex min-h-16 w-full items-start gap-3 py-3 text-left">
                      {body}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Section>
      {q.hasNextPage ? (
        <Button className="self-center" loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>
          {ACTIONS.loadMore}
        </Button>
      ) : null}
    </Content>
  );
}
