import { pageMeta } from "@/lib/site";
import Planner from "@/components/Planner";

export const metadata = pageMeta("/");

export default function Home() {
  return <Planner />;
}
