"use client"

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system", resolvedTheme } = useTheme()

  return (
    <Sonner
      theme={((theme === "system" ? resolvedTheme : theme) ?? "dark") as ToasterProps["theme"]}
      className="toaster group"
      // Clear of the home indicator and rounded corners on phones.
      offset={{ bottom: "max(24px, calc(env(safe-area-inset-bottom) + 12px))", right: "max(24px, env(safe-area-inset-right))" }}
      mobileOffset={{ bottom: "calc(env(safe-area-inset-bottom) + 12px)", left: "max(12px, env(safe-area-inset-left))", right: "max(12px, env(safe-area-inset-right))" }}
      // Undo toasts carry an action; keep them readable and tappable.
      toastOptions={{ classNames: { actionButton: "!h-8 !px-3 !text-xs !font-medium" } }}
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
