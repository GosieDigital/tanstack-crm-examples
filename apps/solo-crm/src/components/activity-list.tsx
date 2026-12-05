import { useRouter } from "@tanstack/react-router"
import { useServerFn } from "@tanstack/react-start"
import {
  RiCheckLine,
  RiDeleteBinLine,
  RiMoreLine,
  RiArrowGoBackLine,
  RiCloseLine,
} from "@remixicon/react"
import { toast } from "sonner"
import type { CrmActivityRecord } from "@gosiedigital/better-auth-crm"

import { ActivityIcon, TaskStatusBadge } from "@/components/crm-badges"
import { errorMessage } from "@/components/form-utils"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { formatDateTime } from "@/lib/format"
import { deleteActivity, setTaskStatus } from "@/server/activities.functions"

/** Activity rows with task actions (complete / reopen / cancel) and delete. */
export function ActivityList({
  activities,
  renderLinks,
}: {
  activities: CrmActivityRecord[]
  renderLinks?: (activity: CrmActivityRecord) => React.ReactNode
}) {
  const router = useRouter()
  const setStatus = useServerFn(setTaskStatus)
  const remove = useServerFn(deleteActivity)

  async function run(action: () => Promise<unknown>, success: string) {
    try {
      await action()
      toast.success(success)
      await router.invalidate()
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  if (activities.length === 0) {
    return <p className="text-sm text-muted-foreground">No activities yet.</p>
  }

  return (
    <ul className="divide-y">
      {activities.map((a) => (
        <li key={a.id} className="flex items-start gap-3 py-3">
          <ActivityIcon type={a.type} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p
                className={`text-sm font-medium ${a.status === "completed" || a.status === "cancelled" ? "text-muted-foreground line-through" : ""}`}
              >
                {a.title}
              </p>
              <TaskStatusBadge status={a.status} dueAt={a.dueAt} />
            </div>
            {a.description && (
              <p className="mt-0.5 text-sm whitespace-pre-wrap text-muted-foreground">
                {a.description}
              </p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              <span className="capitalize">{a.type}</span> ·{" "}
              {formatDateTime(a.occurredAt)}
              {a.type === "task" && a.dueAt && (
                <> · Due {formatDateTime(a.dueAt)}</>
              )}
              {renderLinks?.(a)}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {a.type === "task" && a.status === "open" && (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  void run(
                    () =>
                      setStatus({
                        data: { activityId: a.id, status: "completed" },
                      }),
                    "Task completed"
                  )
                }
              >
                <RiCheckLine />
                Done
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Actions for ${a.title}`}
                  />
                }
              >
                <RiMoreLine />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {a.type === "task" && a.status !== "open" && (
                  <DropdownMenuItem
                    onClick={() =>
                      void run(
                        () =>
                          setStatus({
                            data: { activityId: a.id, status: "open" },
                          }),
                        "Task reopened"
                      )
                    }
                  >
                    <RiArrowGoBackLine />
                    Reopen
                  </DropdownMenuItem>
                )}
                {a.type === "task" && a.status === "open" && (
                  <DropdownMenuItem
                    onClick={() =>
                      void run(
                        () =>
                          setStatus({
                            data: { activityId: a.id, status: "cancelled" },
                          }),
                        "Task cancelled"
                      )
                    }
                  >
                    <RiCloseLine />
                    Cancel task
                  </DropdownMenuItem>
                )}
                {a.type === "task" && <DropdownMenuSeparator />}
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() =>
                    void run(
                      () => remove({ data: { activityId: a.id } }),
                      "Activity deleted"
                    )
                  }
                >
                  <RiDeleteBinLine />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </li>
      ))}
    </ul>
  )
}
