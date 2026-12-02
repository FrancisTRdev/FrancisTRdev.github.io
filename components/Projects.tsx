"use client";
import Image from "next/image";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BookOpen, ExternalLink, Github } from "lucide-react";
import RepoStars from "./RepoStars";
import SectionHeading from "./SectionHeading";

type ProjectItem = {
  imagePath: string;
  title: string;
  type: string;
  /** GitHub `owner/name` whose star count is shown. */
  repo: string;
  description: string;
  skills: string[];
  demoLink?: string;
  repoLink?: string;
  devtoLink?: string;
  repoPrivate?: boolean;
};

const jobProjects: ProjectItem[] = [
  {
    imagePath: "/Forem.png",
    title: "Forem (dev.to)",
    type: "OSS Contributor",
    repo: "forem/forem",
    description:
      `An open-source blogging platform that powers dev.to. Enables software developers to share and grow with other developers worldwide.`,
    skills: [
      "Ruby on Rails",
      "HTML",
      "CSS",
      "TypeScript",
      "PostgreSQL",
      "Redis",
      "Docker",
      "Git",
    ],
    demoLink: "https://dev.to",
    repoLink: "https://github.com/forem/forem/pulls?q=author:FrancisTRdev+is:merged",
    devtoLink: "https://dev.to/francistrdev/series/38569",
  },
  {
    imagePath: "/VirtualCoffee.webp",
    title: "Virtual Coffee",
    type: "OSS Contributor",
    repo: "Virtual-Coffee/virtualcoffee.io",
    description:
      `A community website providing resources and events for developers worldwide.`,
    skills: [
      "HTML",
      "CSS",
      "TypeScript",
      "Next.js",
      "Tailwind CSS",
      "Git",
    ],
    demoLink: "https://virtualcoffee.io/",
    repoLink: "https://github.com/Virtual-Coffee/virtualcoffee.io/pulls?q=author:FrancisTRdev+is:merged",
  },
  {
    imagePath: "/ContributionVillage.webp",
    title: "Contribution Village",
    type: "Personal Project",
    repo: "FrancisTRdev/Contribution-Village",
    description:
      `A GitHub Action that turns a GitHub contribution graph into a little village for your profile README. Busier days grow taller buildings, and it's night in the village when GitHub is in dark mode.`,
    skills: [
      "JavaScript",
      "Node.js",
      "GitHub Actions",
      "GraphQL",
      "SVG",
      "Git",
    ],
    demoLink: "https://github.com/marketplace/actions/contribution-village",
    repoLink: "https://github.com/FrancisTRdev/Contribution-Village",
  },
];

export default function Projects() {
  return (
    <section id="projects" className="scroll-mt-16" data-section="projects">
      <SectionHeading>Projects</SectionHeading>

      <ul role="list" className="flex flex-col gap-8">
        {jobProjects.map((project, index) => (
          <li key={project.title}>
            <Card className="flex w-full flex-col gap-6 p-4 sm:p-6 lg:flex-row lg:gap-8">
              <div className="mx-auto w-full max-w-sm shrink-0 lg:mx-0 lg:w-1/3 lg:max-w-none">
                <Image
                  src={project.imagePath}
                  alt={`Screenshot of ${project.title}`}
                  width={320}
                  height={320}
                  priority={index === 0}
                  className="h-auto w-full rounded-md border border-muted-foreground/20 bg-[#141414]"
                />
              </div>

              <div className="flex w-full flex-col gap-5 lg:w-2/3">
                <CardHeader className="space-y-0 border-l-4 border-primary p-0 pl-4">
                  <div className="flex flex-col gap-2">
                    <CardTitle className="text-2xl font-bold text-primary">
                      {project.title}
                    </CardTitle>
                    <div className="flex flex-col items-center justify-between gap-3 rounded-md border border-primary/15 bg-primary/5 px-3 py-2 text-sm font-medium text-primary md:flex-row">
                      <p>{project.type}</p>
                      <RepoStars repo={project.repo} />
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="flex flex-col gap-5 p-0">
                  <CardDescription className="leading-relaxed">
                    {project.description}
                  </CardDescription>
                  <div className="flex flex-wrap gap-3">
                    {project.demoLink && (
                      <Button asChild size="sm">
                        <a href={project.demoLink} target="_blank" rel="noopener noreferrer" aria-label={`View project demo for ${project.title}`}>
                          <ExternalLink className="mr-2 h-4 w-4" />
                          View Project
                        </a>
                      </Button>
                    )}
                    {project.repoLink ? (
                      <Button asChild variant="outline" size="sm">
                        <a href={project.repoLink} target="_blank" rel="noopener noreferrer" aria-label={`View GitHub repository for ${project.title}`}>
                          <Github className="mr-2 h-4 w-4" />
                          View Repo
                        </a>
                      </Button>
                    ) : project.repoPrivate ? (
                      <span className="inline-flex h-9 items-center rounded-md border border-muted px-3 text-sm text-muted-foreground">
                        Repo Private
                      </span>
                    ) : null}
                    {project.devtoLink && (
                      <Button asChild variant="ghost" size="sm">
                        <a href={project.devtoLink} target="_blank" rel="noopener noreferrer" aria-label={`View article on Dev.to for ${project.title}`}>
                          <BookOpen className="mr-2 h-4 w-4" />
                          View on Dev.to
                        </a>
                      </Button>
                    )}
                  </div>
                </CardContent>

                <CardFooter className="flex-wrap gap-2 p-0">
                  {project.skills.map((skill) => (
                    <Badge key={skill} variant="secondary">
                      {skill}
                    </Badge>
                  ))}
                </CardFooter>
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}