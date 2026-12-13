import type { ReactNode } from "react"

/** Render **bold** spans in a dictionary string. */
export function Rich({ text, boldClassName = "font-semibold text-ink" }: { text: string; boldClassName?: string }): ReactNode {
  return text.split("**").map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className={boldClassName}>
        {part}
      </strong>
    ) : (
      part
    ),
  )
}
