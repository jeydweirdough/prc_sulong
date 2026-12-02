/**
 * Public and authentication shell. On phones each screen fills the viewport on the leaf; from 640 px
 * the screen sits as one phone-width leaf on the desk stock, edged by a hairline rule. Each screen
 * (onboarding, welcome, tabbed auth, simple forms, success) lays itself out.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh justify-center bg-surface sm:items-center sm:bg-bg sm:px-6 sm:py-10">
      <main
        id="main"
        className="relative flex min-h-dvh w-full max-w-[440px] flex-col overflow-hidden bg-surface sm:min-h-[min(820px,calc(100dvh-5rem))] sm:border sm:border-line-strong"
      >
        {children}
      </main>
    </div>
  );
}
