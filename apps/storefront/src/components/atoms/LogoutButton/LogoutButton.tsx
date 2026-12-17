"use client"
import { useLocale } from "@/components/providers/Locale/LocaleProvider"
import { flashToast } from "@/lib/helpers/toast"
import { cn } from "@/lib/utils"

type LogoutButtonProps = {
  unstyled?: boolean
  "data-testid"?: string
} & React.ButtonHTMLAttributes<HTMLButtonElement>

export const LogoutButton: React.FC<LogoutButtonProps> = ({
  unstyled,
  className,
  children,
  "data-testid": dataTestId,
}) => {
  const locale = useLocale()

  const handleSubmit = () => {
    flashToast.afterReload({
      title: "Logged out",
      description: "You have been signed out of your account.",
    })
  }

  return (
    <form
      action={`/api/auth/logout?locale=${encodeURIComponent(locale)}`}
      method="post"
      className="contents"
      onSubmit={handleSubmit}
    >
      <button
        type="submit"
        className={cn(
          !unstyled && "label-md uppercase px-4 py-3 my-3 md:my-0",
          className
        )}
        data-testid={dataTestId}
      >
        {children || "Logout"}
      </button>
    </form>
  )
}
