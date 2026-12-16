export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-6 pt-4">{children}</div>
  );
}
