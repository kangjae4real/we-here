import { Suspense } from "react";
import { RoomLoading } from "@/features/room/RoomLoading";
import { RoomScreen } from "@/features/room/RoomScreen";

// Static shell; roomId is read inside the client component under Suspense (E16).
export default function RoomPage() {
  return (
    <Suspense fallback={<RoomLoading />}>
      <RoomScreen />
    </Suspense>
  );
}
