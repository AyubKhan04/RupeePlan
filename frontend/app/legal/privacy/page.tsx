import LegalPage from "@/components/LegalPage";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/legal/privacy");

export default function Page() {
  return <LegalPage doc="privacy" />;
}
