import LegalPage from "@/components/LegalPage";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/legal/disclaimer");

export default function Page() {
  return <LegalPage doc="disclaimer" />;
}
