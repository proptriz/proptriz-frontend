'use client';

import Header from "@/components/shared/Header";
import Footer from "@/components/shared/Footer";
import { NotificationSettingsPage } from "@/components/NotificationSettings";
import Splash from "@/components/shared/Splash";
import { useAuth } from "@/context/AppContextProvider";


export default function NotificationPage() {
  const { authUser } = useAuth();
 
  if (!authUser) return <Splash showFooter />;

  return (
    <main 
      // pb-24 keeps the last setting clear of the fixed Footer.
      className="w-full min-h-full md:max-w-[650px] mx-auto pb-24"
      style={{ background: "#f5f7f9", fontFamily: "'DM Sans', sans-serif" }}
    >
      <Header />

      <NotificationSettingsPage />

      <Footer />
    </main>
  );
}
