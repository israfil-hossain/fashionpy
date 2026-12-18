export const Dropdown = ({
  children,
  show,
  mobilePosition = "bottom",
  "data-testid": dataTestId,
}: {
  children: React.ReactNode;
  show: boolean;
  /** Mobile placement: bottom sheet (default) or top-centre below the header. */
  mobilePosition?: "bottom" | "top-center";
  "data-testid"?: string;
}) => {
  if (!show) return null;

  const mobileClasses =
    mobilePosition === "top-center"
      ? "fixed left-1/2 top-2 z-[70] w-[calc(100vw-1rem)] max-w-sm -translate-x-1/2 max-h-[70dvh] overflow-y-auto overscroll-contain rounded-lg border border-primary bg-primary text-primary shadow-lg sm:absolute sm:left-auto sm:right-[-8px] sm:top-full sm:z-20 sm:mt-0 sm:max-h-none sm:w-max sm:max-w-none sm:translate-x-0 sm:overflow-visible sm:rounded-sm"
      : "fixed inset-x-2 bottom-2 z-[70] max-h-[70dvh] overflow-y-auto overscroll-contain rounded-lg border border-primary bg-primary text-primary shadow-lg sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-auto sm:right-[-8px] sm:top-full sm:z-20 sm:mt-0 sm:max-h-none sm:w-max sm:max-w-none sm:overflow-visible sm:rounded-sm";

  return (
    <div className={mobileClasses} data-testid={dataTestId ?? "dropdown"}>
      {children}
    </div>
  );
};
