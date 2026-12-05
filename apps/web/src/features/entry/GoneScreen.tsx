"use client";

import { HourglassIcon, LinkIcon, UsersIcon, UserXIcon } from "lucide-react";
import { motion } from "motion/react";
import { Button } from "@/features/ui/controls";
import { Logo } from "@/features/ui/marks";
import { pop, rise } from "@/features/ui/motion";
import { Onboard } from "./Onboard";

const COPY = {
  full: {
    Icon: UsersIcon,
    title: "이 방은 이미 두 명이 꽉 찼어요",
    desc: "둘만의 방이라 더는 들어올 수 없어요",
  },
  expired: {
    Icon: HourglassIcon,
    title: "이 방은 없거나 30일이 지나서 사라졌어요",
    desc: "사진 기록도 함께 지워졌어요",
  },
  removed: {
    Icon: UserXIcon,
    title: "이 방에서 내 자리가 비워졌어요",
    desc: "다시 들어가려면 상대에게 새 초대 링크를 받아 주세요",
  },
  "no-access": {
    Icon: LinkIcon,
    title: "이 기기에선 열 수 없는 방이에요",
    desc: "초대 링크나 내 개인 링크로 열어 주세요",
  },
  "invite-invalid": {
    Icon: LinkIcon,
    title: "초대 링크가 바뀌었어요",
    desc: "상대에게 새 초대 링크를 받아 주세요",
  },
};

export type GoneKind = keyof typeof COPY;

/** S7 방이 꽉 참 / S8 방 만료, and the ways a link can stop working on this device. */
export function GoneScreen({ kind }: { kind: GoneKind }) {
  const { Icon, title, desc } = COPY[kind];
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
          <Icon size={28} strokeWidth={2} aria-hidden />
        </motion.span>
        <motion.h1 variants={rise} className="text-[22px] font-bold">
          {title}
        </motion.h1>
        <motion.p
          variants={rise}
          className="mt-1.5 text-[14px] font-medium text-sub"
        >
          {desc}
        </motion.p>
      </div>
      <motion.div variants={rise}>
        <Button href="/new">새 방 만들기</Button>
      </motion.div>
    </Onboard>
  );
}
