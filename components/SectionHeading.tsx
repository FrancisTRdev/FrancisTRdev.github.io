import type { ReactNode } from "react";

/**
 * Section title shared by Skills, Projects and Blog.
 * Below `lg` it sticks to the top of the viewport as a blurred bar; from `lg`
 * up it is a regular heading above the section content.
 */
export default function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <div className="sticky top-0 z-20 -mx-6 mb-4 w-screen px-6 py-5 backdrop-blur md:-mx-12 md:px-12 lg:static lg:mx-0 lg:mb-8 lg:w-auto lg:p-0 lg:backdrop-blur-none">
      <h2 className="shiny text-xl font-bold uppercase tracking-widest lg:text-3xl lg:normal-case lg:tracking-normal">
        {children}
      </h2>
    </div>
  );
}
