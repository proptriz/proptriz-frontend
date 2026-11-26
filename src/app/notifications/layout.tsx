// body and the App Router root are overflow:hidden (globals.css), so every
// scrollable section needs its own scroll container, like /profile and /property.
export default function Layout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="w-full h-full page-scroll md:max-w-[650px] mx-auto">
      {children}
    </div>
  );
}
