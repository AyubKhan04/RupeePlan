import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/my-plans");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
