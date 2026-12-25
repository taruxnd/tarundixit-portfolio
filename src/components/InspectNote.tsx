"use client";

import { useEffect } from "react";

const HAMMER = String.raw`
      ______________
     |              |
     |   MJOLNIR    |
     |______________|
           |  |
           |  |
           |  |
           |__|
            ()
`;

const LINES = [
  "thor's guarding the good stuff. he does respond to a double tap though",
  "like what you see? say hi: taruxndixit@gmail.com",
];

const markup = `<!--${HAMMER}
  nice try, mate.
  ${LINES.join("\n  ")}

-->`;

let said = false;

/** A hello for anyone who opens the inspect panel: in the Elements and Console tabs. */
export default function InspectNote() {
  useEffect(() => {
    if (said) return;
    said = true;
    console.log(
      `%cnice try, mate 👀%c\n${LINES[0]} ⚡\n${LINES[1]}`,
      "font: 700 32px/1.5 Georgia, serif; color: #efc56a",
      "font: 14px/1.7 system-ui, sans-serif",
    );
  }, []);

  // The attribute reads without unfolding the element; the hammer is inside.
  return <div hidden data-psst="nice try, mate 👀" dangerouslySetInnerHTML={{ __html: markup }} />;
}
