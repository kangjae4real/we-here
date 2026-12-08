"use client";

import { RefreshCwIcon } from "lucide-react";
import { motion } from "motion/react";
import { useEffect } from "react";
import { Onboard } from "@/features/entry/Onboard";
import { Button } from "@/features/ui/controls";
import { Logo } from "@/features/ui/marks";
import { pop, rise } from "@/features/ui/motion";
import { reportThrown } from "@/lib/report";

/** What `error.tsx` and `global-error.tsx` show instead of Next's blank "Application error". */
export function ErrorScreen({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => reportThrown("render", error), [error]);
  return (
    <Onboard>
      <div className="md:hidden">
        <Logo />
      </div>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <motion.span
          variants={pop}
          className="mb-5 grid size-16 place-items-center rounded-full bg-muted"
        >
          <RefreshCwIcon size={28} strokeWidth={2} aria-hidden />
        </motion.span>
        <motion.h1 variants={rise} className="text-[22px] font-bold">
          화면을 불러오지 못했어요
        </motion.h1>
        <motion.p
          variants={rise}
          className="mt-1.5 text-[14px] font-medium text-sub"
        >
          잠시 뒤 다시 시도해 주세요. 문제는 저희에게 자동으로 전달됐어요
        </motion.p>
      </div>
      <motion.div variants={rise} className="flex flex-col gap-3">
        <Button onClick={retry}>다시 시도</Button>
        <Button kind="secondary" href="/">
          처음으로
        </Button>
      </motion.div>
    </Onboard>
  );
}
