"use client";

import { usePathname } from "next/navigation";
import Navbar from "@/components/Navigation/Navbar";
import type { ReactNode } from "react";

interface LayoutWrapperProps {
  children: ReactNode;
}

export default function LayoutWrapper({ children }: LayoutWrapperProps) {
  const pathname = usePathname();
  const hideNavbar = pathname?.startsWith("/auth/");

  return (
    <>
      {!hideNavbar && <Navbar />}
      <main className={hideNavbar ? "min-h-screen" : "min-h-screen"}>
        {children}
      </main>
    </>
  );
}
