"use client";

import dynamic from "next/dynamic";
import Nav from "@/components/Nav";
import Skills from "@/components/Skills";
import Projects from "@/components/Projects";
import Blog from "@/components/Blog";

// three.js is large and purely decorative, so keep it out of the main bundle
// and load it on the client once the page is interactive.
const ThreeBackground = dynamic(() => import("@/components/ThreeBackground"), {
  ssr: false,
});

export default function Home() {
  return (
    <>
      <ThreeBackground />
      <div className="relative z-[1] mx-auto min-h-screen max-w-screen-2xl px-6 py-12 md:px-12 md:py-20 lg:px-24 lg:py-0">
        <div className="lg:flex lg:justify-between lg:gap-4">
          <Nav />
          <main className="flex flex-col gap-16 pt-6 md:gap-24 lg:w-1/2 lg:gap-36 lg:py-24">
            <Skills />
            <Projects />
            <Blog />
          </main>
        </div>
      </div>
    </>
  );
}
