/** The room route's waiting view. Its own module so the join page doesn't pull in the room screen. */
export function RoomLoading({ failing = false }: { failing?: boolean }) {
  return (
    <div className="flex h-dvh items-center justify-center bg-land text-[14px] font-medium text-sub">
      {failing
        ? "연결이 안 돼서 다시 시도하는 중이에요…"
        : "방을 여는 중이에요…"}
    </div>
  );
}
