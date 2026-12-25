"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { CASE_STUDIES_OPEN } from "@/lib/workInProgress";
import { showWorkInProgress } from "./WorkInProgressToast";

/** A link to a case study. While they're closed it shows a note instead. */
export default function CaseStudyLink(props: ComponentProps<typeof Link>) {
  if (CASE_STUDIES_OPEN) return <Link {...props} />;
  return (
    <Link
      {...props}
      prefetch={false}
      onClick={(event) => {
        event.preventDefault();
        showWorkInProgress();
      }}
    />
  );
}
